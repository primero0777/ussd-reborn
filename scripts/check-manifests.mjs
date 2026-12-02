#!/usr/bin/env node
// Fails if any workspace package.json lists a database client or an auth library
// (Requirement 17.5). Usage: node scripts/check-manifests.mjs [rootDir]
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const FORBIDDEN_EXACT = new Set([
  // Database clients and ORMs
  'pg', 'pg-promise', 'postgres', 'mysql', 'mysql2', 'mariadb', 'sqlite', 'sqlite3',
  'better-sqlite3', 'mssql', 'tedious', 'oracledb', 'mongodb', 'mongoose', 'redis',
  'ioredis', 'cassandra-driver', 'knex', 'sequelize', 'typeorm', 'drizzle-orm',
  'kysely', 'prisma', '@prisma/client', '@supabase/supabase-js', 'firebase',
  'firebase-admin', '@vercel/postgres', '@vercel/kv', '@neondatabase/serverless',
  '@planetscale/database', '@libsql/client', 'dynamoose', '@aws-sdk/client-dynamodb',
  // Authentication libraries
  'passport', 'next-auth', '@auth/core', 'lucia', 'better-auth', 'jsonwebtoken',
  'jose', 'express-session', 'cookie-session', 'bcrypt', 'bcryptjs', 'argon2',
  'oidc-client-ts', 'openid-client', '@clerk/clerk-sdk-node', '@auth0/auth0-react',
  'auth0', 'keycloak-js', 'grant',
]);
const FORBIDDEN_PREFIXES = ['passport-', '@clerk/', '@auth0/', '@auth/', '@supabase/', '@prisma/'];
const DEP_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.vercel']);

export function isForbidden(name) {
  return FORBIDDEN_EXACT.has(name) || FORBIDDEN_PREFIXES.some((p) => name.startsWith(p));
}

function findManifests(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) findManifests(join(dir, entry.name), out);
    } else if (entry.name === 'package.json') {
      out.push(join(dir, entry.name));
    }
  }
  return out;
}

/** Returns a list of `{ file, field, name }` violations under `rootDir`. */
export function checkManifests(rootDir) {
  const violations = [];
  for (const file of findManifests(rootDir)) {
    const manifest = JSON.parse(readFileSync(file, 'utf8'));
    for (const field of DEP_FIELDS) {
      for (const name of Object.keys(manifest[field] ?? {})) {
        if (isForbidden(name)) violations.push({ file: relative(rootDir, file), field, name });
      }
    }
  }
  return violations;
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const rootDir = resolve(process.argv[2] ?? '.');
  const violations = checkManifests(rootDir);
  if (violations.length > 0) {
    for (const v of violations) {
      console.error(`Forbidden dependency "${v.name}" in ${v.file} (${v.field})`);
    }
    process.exit(1);
  }
  console.log('Manifest check passed: no database client or auth library.');
}
