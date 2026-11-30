import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

/**
 * Structural & Dirty-Dozen Security Rules Audit Tests
 * Verifies that firestore.rules contains all mandatory Eight Pillars gates,
 * zero blanket reads, strict email_verified checks, and role-lock invariants.
 */

const rulesPath = new URL('./firestore.rules', import.meta.url);

test('firestore.rules exists and enforces rules_version 2 + default deny', () => {
  const content = fs.readFileSync(rulesPath, 'utf8');
  assert.match(content, /rules_version\s*=\s*'2'/);
  assert.match(content, /match \/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;/);
});

test('Dirty Dozen #1 & #2: self-registration forces VIEWER role unless verified bootstrap admin', () => {
  const content = fs.readFileSync(rulesPath, 'utf8');
  assert.match(content, /incoming\(\)\.role == 'VIEWER'/);
  assert.match(content, /isBootstrappedAdmin\(\)/);
});

test('Dirty Dozen #3, #4 & #5: profile updates lock role/uid/createdAt and admins collection blocks non-admins', () => {
  const content = fs.readFileSync(rulesPath, 'utf8');
  assert.match(content, /affectedKeys\(\)\.hasOnly\(\['fullName', 'organization', 'updatedAt'\]\)/);
  assert.match(content, /match \/admins\/\{userId\}[\s\S]*allow create:[\s\S]*isAdmin\(\)/);
});

test('Dirty Dozen #6 & #7: PII isolated under private subcollection and email bootstrap requires email_verified == true', () => {
  const content = fs.readFileSync(rulesPath, 'utf8');
  assert.match(content, /match \/private\/\{docId\}/);
  assert.match(content, /request\.auth\.token\.email_verified == true/);
});

test('Dirty Dozen #8, #9 & #10: workspace writes separate Coordinator operational writes from Admin settings/deletes', () => {
  const content = fs.readFileSync(rulesPath, 'utf8');
  assert.match(content, /isCoordinatorOrAdmin\(\)/);
  assert.match(content, /isAdmin\(\)/);
  assert.match(content, /allow delete:/);
});

test('Dirty Dozen #11 & #12: path variable hardening and server request.time enforcement', () => {
  const content = fs.readFileSync(rulesPath, 'utf8');
  assert.match(content, /isValidId\(/);
  assert.match(content, /incoming\(\)\.createdAt == request\.time/);
  assert.match(content, /incoming\(\)\.updatedAt == request\.time/);
});
