
import { MongoClient } from 'mongodb';

const clone = (value) =>
  value == null ? value : JSON.parse(JSON.stringify(value));

class MongoStore {
  constructor(db) {
    this.db = db;
  }

  async init() {
    await this.db.command({ ping: 1 });
    console.log('MongoDB connected successfully!');
  }

  collection(kind) {
    return this.db.collection(kind);
  }

  async get(kind, id) {
    const document = await this.collection(kind).findOne({ _id: id });
    return clone(document?.data ?? null);
  }

  async put(kind, id, value) {
    await this.collection(kind).replaceOne(
      { _id: id },
      { _id: id, data: clone(value) },
      { upsert: true }
    );

    return clone(value);
  }

  async remove(kind, id) {
    await this.collection(kind).deleteOne({ _id: id });
  }

  async list(kind, predicate = () => true) {
    const documents = await this.collection(kind).find({}).toArray();

    return documents
      .map((document) => clone(document.data))
      .filter(predicate);
  }
}

export async function createStore(env) {
  if (!env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing from environment variables.');
  }

  const client = new MongoClient(env.MONGODB_URI);

  await client.connect();

  const db = client.db(env.MONGODB_DB || 'tug-of-quiz');

  const store = new MongoStore(db);

  await store.init();

  return store;
}
