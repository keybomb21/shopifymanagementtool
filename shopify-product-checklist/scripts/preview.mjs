import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import worker from '../dist/server/index.js';

const sqlite = new DatabaseSync(':memory:');
const migrations = new URL('../drizzle/', import.meta.url);
for (const file of readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
  sqlite.exec(readFileSync(new URL(file, migrations), 'utf8'));
}

export const DB = {
  prepare(sql) {
    const statement = sqlite.prepare(sql);
    return {
      bind(...values) {
        return {
          first: () => statement.get(...values),
          all: () => ({ results: statement.all(...values) }),
          run: () => ({ meta: { changes: statement.run(...values).changes } })
        };
      }
    };
  },
  batch(statements) {
    sqlite.exec('BEGIN');
    try {
      const results = statements.map(statement => statement.run());
      sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  }
};

if (import.meta.main) {
  const portFlag = process.argv.indexOf('--port');
  const port = Number(process.env.PORT || (portFlag > -1 && process.argv[portFlag + 1]) || 4173);

  createServer(async (incoming, outgoing) => {
    const method = incoming.method;
    const request = new Request('http://localhost:' + port + incoming.url, {
      method,
      headers: incoming.headers,
      ...(['GET', 'HEAD'].includes(method) ? {} : { body: Readable.toWeb(incoming), duplex: 'half' })
    });
    const response = await worker.fetch(request, { DB });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  }).listen(port, '0.0.0.0', () => console.log('Local Shopify checklist preview listening on port', port));
}
