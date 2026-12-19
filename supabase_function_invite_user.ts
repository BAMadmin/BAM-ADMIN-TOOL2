// BAM ADMIN TOOL: invite-user (Supabase Edge Function)
// Lets an administrator invite a new user by email. Paste this whole file into the Supabase function editor.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Who is asking?
    const caller = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: { user } } = await caller.auth.getUser();
    if (!user) return reply({ error: "You are not signed in." }, 401);

    // Only administrators may invite
    const admin = createClient(url, service);
    const { data: me } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (!me || me.role !== "admin") return reply({ error: "Only an administrator can invite users." }, 403);

    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const username = String(body.username || "").trim();
    const redirectTo = String(body.redirectTo || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({ error: "Enter a valid email address." }, 400);
    if (!username) return reply({ error: "Enter the person's name." }, 400);

    const { data: taken } = await admin.from("profiles").select("id").ilike("username", username).maybeSingle();
    if (taken) return reply({ error: "That name is already used by another user. Add a surname or initial." }, 400);

    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: { username }, redirectTo });
    if (error) return reply({ error: error.message }, 400);

    const { error: pErr } = await admin.from("profiles").insert({ id: data.user.id, username, email, role: "staff" });
    if (pErr) return reply({ error: "The invitation was sent, but the profile could not be saved: " + pErr.message }, 500);

    // Show it in the Activity Log and the bell
    await admin.from("activity_log").insert({
      user_id: user.id, table_name: "profiles", action: "insert", record_id: data.user.id,
      new_data: { username, email },
    });
    return reply({ ok: true });
  } catch (e) {
    return reply({ error: String((e as Error).message || e) }, 500);
  }
});
