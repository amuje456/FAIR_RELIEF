import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canPerform,
  isRouteAllowed,
  validateEmailAddress,
  validatePasswordStrength,
  validateSignUpForm,
} from './permissions.ts';

test('RBAC permissions: VIEWER is read-only and blocked from operational and admin actions', () => {
  assert.equal(canPerform('VIEWER', 'authenticated', 'view_dashboard'), true);
  assert.equal(canPerform('VIEWER', 'authenticated', 'view_reports'), true);
  assert.equal(canPerform('VIEWER', 'authenticated', 'approve_allocations'), false);
  assert.equal(canPerform('VIEWER', 'authenticated', 'manage_inventory'), false);
  assert.equal(canPerform('VIEWER', 'authenticated', 'manage_disasters'), false);
  assert.equal(canPerform('VIEWER', 'authenticated', 'manage_settings'), false);
  assert.equal(canPerform('VIEWER', 'authenticated', 'manage_users'), false);
});

test('RBAC permissions: COORDINATOR can run operations but cannot alter governance settings, delete disasters, or manage users', () => {
  assert.equal(canPerform('COORDINATOR', 'authenticated', 'manage_disasters'), true);
  assert.equal(canPerform('COORDINATOR', 'authenticated', 'review_approve_requests'), true);
  assert.equal(canPerform('COORDINATOR', 'authenticated', 'approve_allocations'), true);
  assert.equal(canPerform('COORDINATOR', 'authenticated', 'dispatch_and_deliver'), true);
  assert.equal(canPerform('COORDINATOR', 'authenticated', 'manage_inventory'), true);
  assert.equal(canPerform('COORDINATOR', 'authenticated', 'manage_settings'), false);
  assert.equal(canPerform('COORDINATOR', 'authenticated', 'delete_disaster'), false);
  assert.equal(canPerform('COORDINATOR', 'authenticated', 'delete_inventory'), false);
  assert.equal(canPerform('COORDINATOR', 'authenticated', 'manage_users'), false);
});

test('RBAC permissions: ADMINISTRATOR has full permissions while Suspended accounts are denied everything', () => {
  assert.equal(canPerform('ADMINISTRATOR', 'authenticated', 'manage_settings'), true);
  assert.equal(canPerform('ADMINISTRATOR', 'authenticated', 'manage_users'), true);
  assert.equal(canPerform('ADMINISTRATOR', 'authenticated', 'delete_inventory'), true);
  assert.equal(
    canPerform('ADMINISTRATOR', 'authenticated', 'approve_allocations', 'Suspended'),
    false
  );
  assert.equal(canPerform('ADMINISTRATOR', 'landing', 'view_dashboard'), false);
});

test('Route access guard blocks unauthenticated and non-admin user-management access', () => {
  assert.equal(isRouteAllowed('overview', null, 'landing'), false);
  assert.equal(isRouteAllowed('settings', null, 'signin'), false);
  assert.equal(isRouteAllowed('users', 'COORDINATOR', 'authenticated'), false);
  assert.equal(isRouteAllowed('users', 'VIEWER', 'authenticated'), false);
  assert.equal(isRouteAllowed('users', 'ADMINISTRATOR', 'authenticated'), true);
  assert.equal(isRouteAllowed('overview', null, 'demo'), true);
  assert.equal(isRouteAllowed('users', null, 'demo'), false);
  assert.equal(isRouteAllowed('profile', null, 'demo'), false);
});

test('Registration form validation enforces email, password strength, matching confirmation, and acknowledgement', () => {
  assert.equal(validateEmailAddress('coordinator@relief.org'), true);
  assert.equal(validateEmailAddress('bad-email'), false);
  assert.equal(validatePasswordStrength('short1').valid, false);
  assert.equal(validatePasswordStrength('onlyletters').valid, false);
  assert.equal(validatePasswordStrength('Relief2026').valid, true);

  const mismatch = validateSignUpForm({
    fullName: 'Asha Verma',
    email: 'asha@relief.org',
    organization: 'Kaveri Relief Org',
    password: 'Password123',
    confirmPassword: 'Password124',
    acceptedTerms: true,
  });
  assert.equal(mismatch.valid, false);

  const valid = validateSignUpForm({
    fullName: 'Asha Verma',
    email: 'asha@relief.org',
    organization: '',
    password: 'Password123',
    confirmPassword: 'Password123',
    acceptedTerms: true,
  });
  assert.equal(valid.valid, true);
});
