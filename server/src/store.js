import fs from 'node:fs/promises';
import path from 'node:path';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, DeleteCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';

const empty = { games: {}, players: {}, questions: {} };
const clone = (v) => JSON.parse(JSON.stringify(v));

class LocalStore {
  constructor(file) { this.file = path.resolve(file); this.data = clone(empty); }
  async init() {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    try { this.data = JSON.parse(await fs.readFile(this.file, 'utf8')); }
    catch { await this.flush(); }
  }
  async flush() { await fs.writeFile(this.file, JSON.stringify(this.data, null, 2)); }
  async get(kind, id) { return clone(this.data[kind]?.[id] ?? null); }
  async put(kind, id, value) { this.data[kind][id] = clone(value); await this.flush(); return clone(value); }
  async remove(kind, id) { delete this.data[kind][id]; await this.flush(); }
  async list(kind, predicate = () => true) { return Object.values(this.data[kind]).filter(predicate).map(clone); }
}

class DynamoStore {
  constructor(table, region) {
    this.table = table;
    this.client = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));
  }
  key(kind, id) { return { pk: `${kind.toUpperCase()}#${id}`, sk: 'META' }; }
  async init() {}
  async get(kind, id) {
    const out = await this.client.send(new GetCommand({ TableName: this.table, Key: this.key(kind,id) }));
    return out.Item?.data ?? null;
  }
  async put(kind, id, value) {
    await this.client.send(new PutCommand({ TableName: this.table, Item: { ...this.key(kind,id), entity: kind, id, data: value } }));
    return value;
  }
  async remove(kind, id) { await this.client.send(new DeleteCommand({ TableName: this.table, Key: this.key(kind,id) })); }
  async list(kind, predicate = () => true) {
    const out = await this.client.send(new QueryCommand({
      TableName: this.table, IndexName: 'entity-index',
      KeyConditionExpression: 'entity = :e', ExpressionAttributeValues: { ':e': kind }
    })).catch(async () => {
      // If no GSI is configured, query by entity is unavailable. The table's GSI is recommended.
      throw new Error('DynamoDB mode requires a GSI named entity-index (partition key entity). Create it as described in README.');
    });
    return (out.Items ?? []).map(x => x.data).filter(predicate);
  }
}

export async function createStore(env) {
  const store = env.STORAGE_DRIVER === 'dynamodb'
    ? new DynamoStore(env.DYNAMODB_TABLE, env.AWS_REGION)
    : new LocalStore(env.LOCAL_DB_PATH || './data/db.json');
  await store.init();
  return store;
}
