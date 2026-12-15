// Account creation with the privileged backend client. Callers must have verified the Operations Manager role first.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Role } from "@/lib/permissions";

export type NewUser = { email: string; password: string; username: string; fullName: string; role: Role; clientId: number | null; emailNotify: boolean };

export async function createAccount(input: NewUser): Promise<{ ok: true } | { ok: false; error: string }> {
  const taken = await supabaseAdmin.from("profiles").select("id").eq("username", input.username).maybeSingle();
  if (taken.data) return { ok: false, error: "This username is already used." };

  const created = await supabaseAdmin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: { username: input.username, full_name: input.fullName },
  });
  if (created.error || !created.data.user) {
    const msg = created.error?.message ?? "";
    return { ok: false, error: /already/i.test(msg) ? "An account with this email already exists." : msg || "The account could not be created." };
  }
  const id = created.data.user.id;
  const profile = await supabaseAdmin.from("profiles")
    .update({ status: "Active", full_name: input.fullName, client_id: input.role === "bank" ? input.clientId : null, email_notify: input.emailNotify })
    .eq("id", id);
  const role = await supabaseAdmin.from("user_roles").upsert({ user_id: id, role: input.role }, { onConflict: "user_id,role" });
  if (profile.error || role.error) {
    console.error("account setup failed", profile.error, role.error);
    return { ok: false, error: "The account was created but its role could not be saved. Set it from Users Permissions." };
  }
  return { ok: true };
}

export async function setAccountPassword(userId: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { password });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
