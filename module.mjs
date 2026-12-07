import { appRoot } from '@prisma/composer';
import { rawPostgres } from '@prisma/composer-prisma-cloud';
import service from './service.mjs';

const db = rawPostgres({ name: 'db' });

export default appRoot('fluffy-ochre-elephant', ({ provision }) => {
  const database = provision(db);
  provision(service, { deps: { db: database } });
});
