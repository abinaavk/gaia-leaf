import {request} from '@playwright/test';
import {mkdirSync} from 'node:fs';

export default async function globalSetup(config) {
  const baseURL = config.projects[0].use.baseURL;
  mkdirSync('test-results', {recursive: true});
  const ctx = await request.newContext({baseURL});
  const res = await ctx.post('/api/login', {data: {password: 'e2e-test-password-123'}, headers: {'X-Request': 'GaiaLeaf'}});
  if (!res.ok()) throw new Error(`E2E login failed: ${res.status()}`);
  await ctx.storageState({path: 'test-results/auth.json'});
  await ctx.dispose();
}
