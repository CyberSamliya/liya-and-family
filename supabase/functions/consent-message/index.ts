// Supabase Edge Function entry. Needs two secrets, set only in the Supabase dashboard and never in this repository:
// EWKET_MAIL_USER (the Google Workspace address) and EWKET_MAIL_PASSWORD (an app password for it).
// Port 465 is used because Supabase blocks 25 and 587.
import nodemailer from "npm:nodemailer@11.4.1";
import { handle } from "./handler.js";
const env = (k: string) => Deno.env.get(k) ?? "";
const mail = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: env("EWKET_MAIL_USER"), pass: env("EWKET_MAIL_PASSWORD") } });
Deno.serve((req: Request) => handle(req, {
  url: env("SUPABASE_URL"), serverKey: JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}").default ?? env("SUPABASE_SERVICE_ROLE_KEY"), fetch,
  send: (m: { to: string; subject: string; text: string }) => mail.sendMail({ from: "Ewket Kids <hello@ewketkids.org>", ...m }),
}));
