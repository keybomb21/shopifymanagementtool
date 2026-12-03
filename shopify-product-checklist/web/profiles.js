const days = [['mon', 'Mon'], ['tue', 'Tue'], ['wed', 'Wed'], ['thu', 'Thu'], ['fri', 'Fri'], ['sat', 'Sat'], ['sun', 'Sun']];
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const imageLimit = 8 * 1024 * 1024;
const photoSize = 256;

function photoUrl(member) {
  return member.avatarVersion ? '/api/account/profile/avatar?member=' + encodeURIComponent(member.id) +
    '&version=' + encodeURIComponent(member.avatarVersion) : '';
}

function avatar(element, name, url) {
  const initials = element.querySelector('span');
  const photo = element.querySelector('img');
  initials.textContent = name.trim().split(/\s+/).slice(0, 2).map(part => [...part][0]?.toUpperCase()).join('') || '?';
  if ((photo.getAttribute('src') ?? '') === url) return;
  photo.hidden = true;
  if (url) {
    photo.onload = () => { photo.hidden = false; };
    photo.onerror = () => { photo.hidden = true; };
    photo.src = url;
  } else {
    photo.removeAttribute('src');
  }
}

export function showMemberAvatar(member) {
  avatar(document.querySelector('#account-avatar'), member?.name ?? '', member ? photoUrl(member) : '');
}

async function resizePhoto(file) {
  if (!imageTypes.includes(file.type) || file.size > imageLimit) {
    throw new Error('Choose a JPG, PNG or WebP image under 8 MB.');
  }
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This photo could not be opened. Choose another image.');
  });
  try {
    const crop = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = photoSize;
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#fff';
    context.fillRect(0, 0, photoSize, photoSize);
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, (bitmap.width - crop) / 2, (bitmap.height - crop) / 2, crop, crop, 0, 0, photoSize, photoSize);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .86));
    if (!blob || blob.size > 96 * 1024) throw new Error('This photo could not be resized. Choose another image.');
    return blob;
  } finally {
    bitmap.close();
  }
}

function encodePhoto(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('This profile photo could not be read.'));
    reader.readAsDataURL(blob);
  });
}

function directoryCard(member) {
  const entry = document.createElement('li');
  entry.className = 'profile-directory-card';
  const heading = document.createElement('div');
  heading.className = 'profile-summary';
  const picture = document.createElement('span');
  picture.className = 'member-avatar profile-avatar';
  picture.setAttribute('aria-hidden', 'true');
  const image = document.createElement('img');
  image.alt = '';
  image.hidden = true;
  picture.append(document.createElement('span'), image);
  avatar(picture, member.name, photoUrl(member));
  const identity = document.createElement('div');
  const name = document.createElement('h3');
  name.textContent = member.name;
  identity.append(name);
  if (member.position) {
    const position = document.createElement('p');
    position.textContent = member.position;
    identity.append(position);
  }
  heading.append(picture, identity);
  entry.append(heading);
  if (member.bio) {
    const bio = document.createElement('p');
    bio.className = 'profile-bio';
    bio.textContent = member.bio;
    entry.append(bio);
  }
  const contacts = document.createElement('dl');
  contacts.className = 'profile-directory-contacts';
  for (const [label, address] of [['Contact email', member.contactEmail], ['Microsoft Teams email', member.teamsEmail]]) {
    if (!address) continue;
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    term.textContent = label;
    value.textContent = address;
    contacts.append(term, value);
  }
  if (contacts.children.length) entry.append(contacts);
  if (member.timezone) {
    const schedule = document.createElement('p');
    schedule.className = 'profile-schedule';
    const label = document.createElement('strong');
    if (member.shiftDays.length) {
      label.textContent = 'Shift schedule';
      const labels = days.filter(([day]) => member.shiftDays.includes(day)).map(([, text]) => text);
      const overnight = member.shiftEnd < member.shiftStart ? ' (ends next day)' : '';
      schedule.append(label, document.createElement('br'),
        labels.join(', ') + ' · ' + member.shiftStart + '–' + member.shiftEnd + overnight + ' · ' + member.timezone);
    } else {
      label.textContent = 'Work timezone';
      schedule.append(label, document.createElement('br'), member.timezone);
    }
    entry.append(schedule);
  }
  return entry;
}

export function connectProfiles({ request, onSave }) {
  const open = document.querySelector('#open-profile');
  const directoryOpen = document.querySelector('#open-directory');
  const dialog = document.querySelector('#profile-dialog');
  const form = document.querySelector('#profile-form');
  const fields = document.querySelector('#profile-fields');
  const save = document.querySelector('#profile-save');
  const close = document.querySelector('#profile-close');
  const headerClose = document.querySelector('#profile-header-close');
  const email = document.querySelector('#profile-email');
  const status = document.querySelector('#profile-status');
  const error = document.querySelector('#profile-error');
  const picture = document.querySelector('#profile-picture');
  const input = document.querySelector('#profile-photo');
  const remove = document.querySelector('#profile-remove-photo');
  const timezone = form.elements.namedItem('timezone');
  const daysBox = document.querySelector('#profile-shift-days');
  const directory = document.querySelector('#directory-dialog');
  const directoryList = document.querySelector('#directory-list');
  const directoryStatus = document.querySelector('#directory-status');

  let profile;
  let replacement;
  let previewUrl = '';
  let photoSequence = 0;
  let profileSequence = 0;
  let directorySequence = 0;
  let reading = false;
  let saving = false;

  const zones = new Set(['UTC', 'Asia/Manila', 'Australia/Sydney', 'Australia/Brisbane', 'Australia/Perth',
    'Australia/Adelaide', 'Australia/Melbourne', Intl.DateTimeFormat().resolvedOptions().timeZone,
    ...(Intl.supportedValuesOf?.('timeZone') ?? [])]);
  for (const zone of [...zones].filter(Boolean).sort()) timezone.add(new Option(zone.replaceAll('_', ' '), zone));
  for (const [day, label] of days) {
    const control = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.name = 'shiftDay';
    checkbox.value = day;
    const text = document.createElement('span');
    text.textContent = label;
    control.append(checkbox, text);
    daysBox.append(control);
  }

  function feedback(message, failure = false) {
    status.textContent = failure ? '' : message;
    error.textContent = failure ? message : '';
    error.hidden = !failure;
  }

  function showPhoto() {
    const url = replacement === undefined && profile ? photoUrl(profile) : previewUrl;
    avatar(picture, form.elements.namedItem('name').value, url);
    remove.hidden = !url;
  }

  function resetPhoto() {
    photoSequence += 1;
    reading = false;
    input.value = '';
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
    replacement = undefined;
  }

  function fill(latest) {
    profile = latest;
    if (latest.timezone && !zones.has(latest.timezone)) {
      zones.add(latest.timezone);
      timezone.add(new Option(latest.timezone.replaceAll('_', ' '), latest.timezone));
    }
    for (const field of ['name', 'position', 'bio', 'contactEmail', 'teamsEmail', 'timezone', 'shiftStart', 'shiftEnd']) {
      form.elements.namedItem(field).value = latest[field] ?? '';
    }
    for (const box of daysBox.querySelectorAll('input')) box.checked = latest.shiftDays.includes(box.value);
    email.textContent = latest.email;
    showPhoto();
  }

  open.addEventListener('click', async () => {
    const sequence = ++profileSequence;
    fields.disabled = save.disabled = true;
    profile = null;
    form.reset();
    resetPhoto();
    email.textContent = '';
    showPhoto();
    feedback('Loading your profile…');
    dialog.showModal();
    try {
      const { profile: latest } = await request('/api/account/profile');
      if (sequence !== profileSequence) return;
      fill(latest);
      fields.disabled = save.disabled = false;
      feedback('');
    } catch (failure) {
      if (sequence === profileSequence) feedback(failure.message, true);
    }
  });

  const closeProfile = () => { if (!saving) dialog.close(); };
  close.addEventListener('click', closeProfile);
  headerClose.addEventListener('click', closeProfile);
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    profileSequence += 1;
    resetPhoto();
  });
  dialog.addEventListener('cancel', event => {
    if (saving) event.preventDefault();
  });
  form.elements.namedItem('name').addEventListener('input', showPhoto);
  remove.addEventListener('click', () => {
    resetPhoto();
    replacement = null;
    showPhoto();
    save.disabled = false;
    feedback('Photo removed from the preview. Save your profile to apply the change.');
  });
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    const sequence = ++photoSequence;
    reading = save.disabled = true;
    feedback('Preparing photo…');
    try {
      const blob = await resizePhoto(file);
      if (sequence !== photoSequence) return;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(blob);
      replacement = blob;
      showPhoto();
      feedback('');
    } catch (failure) {
      if (sequence === photoSequence) feedback(failure.message, true);
    } finally {
      if (sequence === photoSequence) {
        reading = save.disabled = false;
        input.value = '';
      }
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!profile || reading || saving) return;
    const values = new FormData(form);
    const details = Object.fromEntries(values);
    delete details.shiftDay;
    details.shiftDays = values.getAll('shiftDay');
    saving = save.disabled = close.disabled = headerClose.disabled = fields.disabled = true;
    feedback('Saving profile…');
    try {
      if (replacement !== undefined) details.avatar = replacement === null ? null : await encodePhoto(replacement);
      const { profile: latest } = await request('/api/account/profile', 'PATCH', details);
      resetPhoto();
      fill(latest);
      onSave(latest);
      feedback('Profile saved.');
    } catch (failure) {
      feedback(failure.message, true);
    } finally {
      saving = save.disabled = close.disabled = headerClose.disabled = fields.disabled = false;
    }
  });

  directoryOpen.addEventListener('click', async () => {
    const sequence = ++directorySequence;
    directoryStatus.textContent = 'Loading the team directory…';
    directoryList.replaceChildren();
    directory.showModal();
    try {
      const { profiles } = await request('/api/account/profiles');
      if (sequence !== directorySequence) return;
      directoryList.replaceChildren(...profiles.map(directoryCard));
      directoryStatus.textContent = profiles.length ? '' : 'There are no active team profiles.';
    } catch (failure) {
      if (sequence === directorySequence) directoryStatus.textContent = failure.message;
    }
  });
  document.querySelector('#directory-close').addEventListener('click', () => directory.close());
  open.hidden = directoryOpen.hidden = false;
}
