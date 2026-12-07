import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const collections = new Set([
  "expenses",
  "settlements",
  "couple_settings",
  "incomes",
  "salaries",
  "recurring_items",
  "custom_categories",
  "expense_settlements",
]);

function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) return json({ error: "Faça login para continuar." }, 401);

    const { data: membership, error: membershipError } = await supabase
      .from("couple_memberships")
      .select("couple_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (membershipError) return json({ error: "Não foi possível validar o espaço do casal." }, 500);
    if (!membership?.couple_id) return json({ error: "Sua conta ainda não está vinculada a um casal." }, 403);

    const body = await request.json().catch(() => null) as {
      action?: string;
      args?: {
        collection?: string;
        id?: string;
        value?: Record<string, unknown>;
        idempotency_key?: string;
      };
    } | null;

    const action = body?.action;
    const args = body?.args ?? {};
    const collection = args.collection;

    if (!action || !["records.list", "records.create", "records.replace", "records.delete"].includes(action)) {
      return json({ error: "Operação inválida." }, 400);
    }
    if (!collection || !collections.has(collection)) return json({ error: "Coleção inválida." }, 400);

    if (action === "records.list") {
      const { data, error } = await supabase
        .from("meta_couple_records")
        .select("record_id,value,created_at,updated_at")
        .eq("couple_id", membership.couple_id)
        .eq("collection", collection)
        .order("created_at", { ascending: true });

      if (error) return json({ error: "Não foi possível carregar os registros." }, 500);

      return json({
        data: {
          records: (data ?? []).map((row) => ({
            id: row.record_id,
            value: { ...(row.value as Record<string, unknown>), coupleId: membership.couple_id },
          })),
        },
      });
    }

    if (action === "records.create") {
      if (!args.value || typeof args.value !== "object" || Array.isArray(args.value)) {
        return json({ error: "Dados do registro inválidos." }, 400);
      }

      const recordId = args.idempotency_key?.trim() || crypto.randomUUID();
      const value = { ...args.value, coupleId: membership.couple_id };

      const { data, error } = await supabase
        .from("meta_couple_records")
        .upsert({
          couple_id: membership.couple_id,
          collection,
          record_id: recordId,
          value,
          created_by: user.id,
          updated_at: new Date().toISOString(),
        }, { onConflict: "couple_id,collection,record_id" })
        .select("record_id,value")
        .single();

      if (error) return json({ error: "Não foi possível salvar o registro." }, 500);
      return json({ data: { id: data.record_id, value: data.value } }, 201);
    }

    if (!args.id || typeof args.id !== "string") return json({ error: "Identificador inválido." }, 400);

    if (action === "records.replace") {
      if (!args.value || typeof args.value !== "object" || Array.isArray(args.value)) {
        return json({ error: "Dados do registro inválidos." }, 400);
      }

      const value = { ...args.value, coupleId: membership.couple_id };
      const { data, error } = await supabase
        .from("meta_couple_records")
        .update({ value, updated_at: new Date().toISOString() })
        .eq("couple_id", membership.couple_id)
        .eq("collection", collection)
        .eq("record_id", args.id)
        .select("record_id,value")
        .maybeSingle();

      if (error) return json({ error: "Não foi possível atualizar o registro." }, 500);
      if (!data) return json({ error: "Registro não encontrado neste espaço financeiro." }, 404);
      return json({ data: { id: data.record_id, value: data.value } });
    }

    const { data, error } = await supabase
      .from("meta_couple_records")
      .delete()
      .eq("couple_id", membership.couple_id)
      .eq("collection", collection)
      .eq("record_id", args.id)
      .select("record_id")
      .maybeSingle();

    if (error) return json({ error: "Não foi possível excluir o registro." }, 500);
    if (!data) return json({ error: "Registro não encontrado neste espaço financeiro." }, 404);
    return json({ data: { id: data.record_id } });
  } catch {
    return json({ error: "Ocorreu um erro inesperado ao processar a solicitação." }, 500);
  }
}
