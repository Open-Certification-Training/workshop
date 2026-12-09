import { AsyncLocalStorage } from "node:async_hooks";
import { betterAuth } from "better-auth";
import { getOAuthState } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { pool } from "./db";
import { validDisplayName } from "./validate";
import { env } from "./env";
import { mailConfigured, sendMail } from "./mail";
const googleClient = env.google;
const google = googleClient
  ? {
      clientId: googleClient.clientId,
      clientSecret: googleClient.clientSecret,
      requireEmailVerification: true,
      includeGrantedScopes: false,
      mapProfileToUser: (profile: { name?: string }) => {
        const name = profile.name?.trim() || "";
        return { name: validDisplayName(name) ? name : "Contributor" };
      },
    }
  : undefined;
export const googleSignInEnabled = Boolean(google);
export function signInErrorMessage(error: string, method?: string) {
  if (error === "state_mismatch" || error === "state_not_found")
    return "This sign-in request expired or no longer matches this browser. Start again in this browser.";
  if (method === "link-google")
    return "Google could not be connected. Try again with the same email address as this account.";
  if (method !== "google")
    return "Sign-in could not be completed. Please try again.";
  if (error === "verify_mailbox_first")
    return "Sign in by email once, then choose Connect Google in account settings.";
  if (error === "access_denied")
    return "Google sign-in was canceled. You can try again or use an email link.";
  return "Google sign-in could not be completed. You can try again or use an email link.";
}
export const localDemo = env.localDemo;
export function isMaintainer(email: string) {
  return env.maintainerEmails.includes(email.toLowerCase());
}
export const localMail = new AsyncLocalStorage<{
  email: string;
  url: string;
}>();
function buildAuth() {
  // Passkeys are bound to the public origin, so they work on APP_URL only.
  const appOrigin = env.appUrl ? new URL(env.appUrl) : null;
  return betterAuth({
    baseURL: env.appUrl,
    secret: env.betterAuthSecret,
    database: pool,
    socialProviders: { google },
    // Match the signed cookie's lifetime to Better Auth's ten-minute OAuth verification record.
    advanced: { cookies: { state: { attributes: { maxAge: 10 * 60 } } } },
    onAPIError: { errorURL: "/sign-in" },
    account: { encryptOAuthTokens: true },
    user: {
      async validateUserInfo({ user, source }) {
        if (
          source.oauth?.providerId !== "google" ||
          source.action === "sign-in"
        )
          return;
        const profile = source.oauth.profile;
        if (!profile || profile.email_verified !== true)
          return { error: "email_not_verified" };
        if (user.email?.toLowerCase().endsWith("@gmail.com") || profile.hd)
          return;
        // For third-party mailboxes, only bind Google after the mailbox owner signs in.
        if (
          source.action === "link-account" &&
          (await getOAuthState())?.link?.userId === user.id
        )
          return;
        return { error: "verify_mailbox_first" };
      },
    },
    plugins: [
      magicLink({
        storeToken: "hashed",
        sendMagicLink: async ({ email, url }) => {
          const local = localMail.getStore();
          if (localDemo && local?.email === email) {
            local.url = url;
            return;
          }
          if (mailConfigured()) {
            await sendMail({
              to: email,
              subject: "Sign in to Question Workshop",
              text: `Open this link to sign in to Question Workshop:\n\n${url}\n\nIf you did not request it, you can ignore this email.`,
            });
          } else if (localDemo) {
            // The development mail sink is available only to the terminal operator.
            console.log(`\nLocal sign-in email for ${email}\n${url}\n`);
          } else throw Error("Email delivery is not configured.");
        },
      }),
      // Registration requires a signed-in session, so a passkey is only added
      // to an account whose email address has been confirmed by link.
      passkey({
        rpID: appOrigin?.hostname,
        rpName: "Question Workshop",
        origin: appOrigin?.origin,
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "preferred",
        },
      }),
      nextCookies(),
    ],
  });
}
let instance: ReturnType<typeof buildAuth> | undefined;
export function getAuth() {
  return (instance ??= buildAuth());
}
