import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const password = z.string().min(8, "Password must be at least 8 characters").max(72);

const newUserSchema = z.object({
  email: z.string().trim().email().max(255),
  password,
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/, "Username may use letters, numbers, dot, dash and underscore"),
  fullName: z.string().trim().min(1).max(100),
  role: z.enum(["operations_manager", "team_leader", "admin", "reviewer", "bank"]),
  clientId: z.number().int().nullable(),
  emailNotify: z.boolean(),
});

type Result = { ok: true } | { ok: false; error: string };
const DENIED: Result = { ok: false, error: "Only the Operations Manager can manage accounts." };

/** Operations Manager adds an account that can sign in straight away. */
export const createUserAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => newUserSchema.parse(d))
  .handler(async ({ data, context }): Promise<Result> => {
    const check = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "operations_manager" });
    if (check.error || check.data !== true) return DENIED;
    if (data.role === "bank" && data.clientId === null) return { ok: false, error: "Choose the bank this account belongs to." };
    const { createAccount } = await import("./users.server");
    return createAccount(data);
  });

/** Operations Manager sets a new password for an account. */
export const setUserPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), password }).parse(d))
  .handler(async ({ data, context }): Promise<Result> => {
    const check = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "operations_manager" });
    if (check.error || check.data !== true) return DENIED;
    const { setAccountPassword } = await import("./users.server");
    return setAccountPassword(data.userId, data.password);
  });
