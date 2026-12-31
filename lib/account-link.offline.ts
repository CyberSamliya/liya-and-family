"use client";
// Used in place of account-link.ts in the test site, so it can never reach the real parent accounts.
import type { Learner } from "./learning-storage";
import type { CheckItem } from "./progress-sync";
export const parentSignedIn = () => false;
export const deviceLinked = (studentId?: string) => !!studentId && false;
export async function claimDeviceCode(code: string): Promise<{ studentId: string; grade: string }> { void code; throw new Error("Parent accounts are turned off on this test site."); }
export async function saveToAccount(learner: Learner) { void learner; return false; }
export async function accountChecks(learner: Learner): Promise<CheckItem[] | null> { void learner; return null; }
export function useAccountSync(learner: Learner) { void learner; }
