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
  const frequency = String(formData.get("frequency") ?? "monthly");
  const startsOn = String(formData.get("starts_on") ?? new Date().toISOString().slice(0,10));
  const endsOn = String(formData.get("ends_on") ?? "").trim() || null;
  const maxOccurrencesRaw = String(formData.get("max_occurrences") ?? "").trim();
  const maxOccurrences = maxOccurrencesRaw ? Number(maxOccurrencesRaw) : null;
  const visibility = String(formData.get("visibility") ?? "shared");
  const status = String(formData.get("status") ?? "active");
  const notes = String(formData.get("notes") ?? "").trim();
  const id = String(formData.get("id") ?? "").trim();

  if (!description || description.length > 160 || !Number.isFinite(amount) || amount <= 0 ||
      !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31 ||
      !["weekly", "monthly", "yearly"].includes(frequency) || !/^\\d{4}-\\d{2}-\\d{2}$/.test(startsOn) ||
      (endsOn !== null && !/^\\d{4}-\\d{2}-\\d{2}$/.test(endsOn)) ||
      (maxOccurrences !== null && (!Number.isInteger(maxOccurrences) || maxOccurrences < 1)) ||
      !["shared", "private"].includes(visibility) ||
      !["active", "paused", "cancelled"].includes(status)) {
    redirect("/recorrentes?error=dados-invalidos");
  }

  const { data: membership } = await supabase.from("couple_memberships")
    .select("couple_id").eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");

  const values = { description, amount, due_day: dueDay, frequency, starts_on: startsOn, ends_on: endsOn, max_occurrences: maxOccurrences, visibility, status, notes: notes || null };
  if (id) {
    const { error } = await supabase.from("recurring_expenses")
      .update(values).eq("id", id).eq("owner_user_id", user.id);
    if (error) redirect("/recorrentes?error=nao-salvou");

    // Keep the linked upcoming transaction in sync while it is still pending.
    await supabase.from("financial_transactions").update({
      description,
      amount,
      visibility,
      notes: notes || `Despesa recorrente · vence todo dia ${dueDay}`,
    }).eq("recurring_expense_id", id).eq("couple_id", membership.couple_id).eq("status", "pending");
  } else {
    const { data: recurring, error: recurringError } = await supabase.from("recurring_expenses")
      .insert({ ...values, couple_id: membership.couple_id, owner_user_id: user.id })
      .select("id").single();

    if (recurringError || !recurring) redirect("/recorrentes?error=nao-salvou");

    const occurredOn = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
    }).format(new Date());

    const { error: transactionError } = await supabase.from("financial_transactions").insert({
      couple_id: membership.couple_id,
      owner_user_id: user.id,
      recurring_expense_id: recurring.id,
      kind: "expense",
      description,
      amount,
      occurred_on: occurredOn,
      status: "pending",
      visibility,
      notes: notes || `Despesa recorrente · vence todo dia ${dueDay}`,
    });

    if (transactionError) {
      await supabase.from("recurring_expenses").delete()
        .eq("id", recurring.id).eq("owner_user_id", user.id);
      redirect("/recorrentes?error=nao-salvou");
    }
  }

  redirect("/recorrentes?saved=1");
}


export async function markRecurringExpensePaid(formData: FormData) {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) redirect("/recorrentes?error=nao-salvou");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase.rpc("mark_recurring_expense_paid", {
    p_recurring_expense_id: id,
  });

  if (error) redirect("/recorrentes?error=nao-salvou");
  redirect(data ? "/recorrentes?paid=1" : "/recorrentes?alreadyPaid=1");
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


export async function saveRecurringIncome(formData: FormData) {
  const description = String(formData.get("description") ?? "").trim();
  const amount = Number(String(formData.get("amount") ?? "").replace(",", "."));
  const paymentDay = Number(formData.get("payment_day"));
  const frequency = String(formData.get("frequency") ?? "monthly");
  const startsOn = String(formData.get("starts_on") ?? new Date().toISOString().slice(0,10));
  if (!description || description.length > 160 || !Number.isFinite(amount) || amount <= 0 ||
      !Number.isInteger(paymentDay) || paymentDay < 1 || paymentDay > 31 ||
      !["weekly","monthly","yearly"].includes(frequency) || !/^\\d{4}-\\d{2}-\\d{2}$/.test(startsOn)) {
    redirect("/recorrentes?tab=receitas&error=dados-invalidos");
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships").select("couple_id").eq("user_id",user.id).maybeSingle();
  if (!membership) redirect("/casal");
  const { error } = await supabase.from("recurring_incomes").insert({
    couple_id:membership.couple_id, owner_user_id:user.id, description, amount,
    payment_day:paymentDay, frequency, starts_on:startsOn, status:"active"
  });
  if (error) redirect("/recorrentes?tab=receitas&error=nao-salvou");
  redirect("/recorrentes?tab=receitas&saved=1");
}

export async function updateRecurringIncomeStatus(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!id || !["active","paused","cancelled"].includes(status)) redirect("/recorrentes?tab=receitas&error=nao-salvou");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships").select("couple_id").eq("user_id",user.id).maybeSingle();
  if (!membership) redirect("/casal");
  const { error } = await supabase.from("recurring_incomes").update({status}).eq("id",id).eq("couple_id",membership.couple_id).eq("owner_user_id",user.id);
  if (error) redirect("/recorrentes?tab=receitas&error=nao-salvou");
  redirect("/recorrentes?tab=receitas&saved=1");
}


export async function updateRecurringExpenseStatus(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!id || !["active","paused","cancelled"].includes(status)) redirect("/recorrentes?error=nao-salvou");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships").select("couple_id").eq("user_id",user.id).maybeSingle();
  if (!membership) redirect("/casal");
  const { error } = await supabase.from("recurring_expenses").update({status}).eq("id",id).eq("couple_id",membership.couple_id).eq("owner_user_id",user.id);
  if (error) redirect("/recorrentes?error=nao-salvou");
  redirect("/recorrentes?saved=1");
}

export async function deleteRecurringIncome(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships").select("couple_id").eq("user_id",user.id).maybeSingle();
  if (!membership) redirect("/casal");
  const { error } = await supabase.from("recurring_incomes").delete().eq("id",id).eq("couple_id",membership.couple_id).eq("owner_user_id",user.id);
  if (error) redirect("/recorrentes?tab=receitas&error=nao-salvou");
  redirect("/recorrentes?tab=receitas&deleted=1");
}
