"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function saveRecurringExpense(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const description = String(formData.get("description") ?? "").trim();
  const amount = Number(String(formData.get("amount") ?? "").replace(",", "."));
  const dueDay = Number(formData.get("due_day"));
  const visibility = String(formData.get("visibility") ?? "shared");
  const status = String(formData.get("status") ?? "active");
  const notes = String(formData.get("notes") ?? "").trim();
  const id = String(formData.get("id") ?? "").trim();

  if (!description || description.length > 160 || !Number.isFinite(amount) || amount <= 0 ||
      !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31 ||
      !["shared", "private"].includes(visibility) ||
      !["active", "paused", "cancelled"].includes(status)) {
    redirect("/recorrentes?error=dados-invalidos");
  }

  const { data: membership } = await supabase.from("couple_memberships")
    .select("couple_id").eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");

  const values = { description, amount, due_day: dueDay, visibility, status, notes: notes || null };
  const result = id
    ? await supabase.from("recurring_expenses").update(values).eq("id", id).eq("owner_user_id", user.id)
    : await supabase.from("recurring_expenses").insert({ ...values, couple_id: membership.couple_id, owner_user_id: user.id });

  if (result.error) redirect("/recorrentes?error=nao-salvou");
  redirect("/recorrentes?saved=1");
}


export async function markRecurringExpensePaid(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships")
    .select("couple_id").eq("user_id", user.id).maybeSingle();
  if (!membership || !id) redirect("/recorrentes?error=nao-salvou");
  const { data: expense } = await supabase.from("recurring_expenses")
    .select("id,description,amount,visibility,status,owner_user_id,couple_id")
    .eq("id", id).eq("couple_id", membership.couple_id).maybeSingle();
  if (!expense || expense.status !== "active" || (expense.visibility === "private" && expense.owner_user_id !== user.id)) {
    redirect("/recorrentes?error=nao-salvou");
  }
  const month = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7) + "-01";
  const { error } = await supabase.from("recurring_expense_payments").insert({
    recurring_expense_id: expense.id,
    couple_id: membership.couple_id,
    owner_user_id: user.id,
    period_start: month,
    amount: expense.amount,
  });
  if (error && !String(error.code).includes("23505")) redirect("/recorrentes?error=nao-salvou");
  redirect("/recorrentes?paid=1");
}


export async function deleteRecurringExpense(formData: FormData) {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) redirect("/recorrentes?error=nao-foi-possivel-excluir");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships")
    .select("couple_id").eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");
  const { error } = await supabase.from("recurring_expenses")
    .delete().eq("id", id).eq("couple_id", membership.couple_id).eq("owner_user_id", user.id);
  if (error) redirect("/recorrentes?error=nao-foi-possivel-excluir");
  redirect("/recorrentes?deleted=1");
}
