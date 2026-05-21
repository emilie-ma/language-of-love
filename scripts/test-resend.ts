import { config } from "dotenv";
import { Resend } from "resend";

config({ path: ".env.local" });

const apiKey = process.env.RESEND_API_KEY?.trim();
if (!apiKey) {
  console.error("RESEND_API_KEY is not set in .env.local");
  process.exit(1);
}

const resend = new Resend(apiKey);
const from =
  process.env.RESEND_FROM_EMAIL?.trim() ??
  "Language of Love <hello@languageoflove.app>";
const to = "emiliema@berkeley.edu";

async function main() {
  const { data, error } = await resend.emails.send({
    from,
    to: [to],
    subject: "Language of Love — invite test",
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; line-height: 1.6;">
        <h1 style="font-size: 20px;">Resend is working</h1>
        <p>This is a test email from Language of Love confirming that Resend is properly initialized.</p>
      </div>
    `.trim(),
  });

  if (error) {
    console.error("Send failed:", error.message);
    process.exit(1);
  }

  console.log("Email sent successfully.");
  console.log("Message ID:", data?.id);
}

main().catch((err) => {
  console.error("Unexpected error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
