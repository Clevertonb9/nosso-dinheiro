"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function initialDueDate(startsOn: string, dueDay: number, frequency: string) {
  const [year, month, day] = startsOn.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, day));
  if (frequency === "weekly") return startsOn;
  const build = (y: number, m: number) => {
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 1, Math.min(dueDay, lastDay)));
  };
  let candidate = frequency === "yearly" ? build(year, month) : build(year, month);
  if (candidate < start) candidate = frequency === "yearly" ? build(year + 1, month) : build(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1);
  return candidate.toISOString().slice(0, 10);
}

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
  const shareOne = Number(String(formData.get("share_one") ?? "0").replace(",", "."));
  const shareTwo = Number(String(formData.get("share_two") ?? "0").replace(",", "."));
  const notes = String(formData.get("notes") ?? "").trim();
  const categoryId = String(formData.get("category_id") ?? "").trim() || null;
  const id = String(formData.get("id") ?? "").trim();

  if (!description || description.length > 160 || !Number.isFinite(amount) || amount <= 0 ||
      !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31 ||
      !["weekly", "monthly", "yearly"].includes(frequency) || !/^\d{4}-\d{2}-\d{2}$/.test(startsOn) ||
      (endsOn !== null && !/^\d{4}-\d{2}-\d{2}$/.test(endsOn)) ||
      (maxOccurrences !== null && (!Number.isInteger(maxOccurrences) || maxOccurrences < 1)) ||
      !["shared", "private"].includes(visibility) ||
      !["active", "paused", "cancelled"].includes(status)) {
    redirect("/recorrentes?error=dados-invalidos");
  }

  const { data: membership } = await supabase.from("couple_memberships")
    .select("couple_id").eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");
  const { data: members } = await supabase.from("couple_memberships")
    .select("user_id,joined_at").eq("couple_id", membership.couple_id).order("joined_at", {ascending:true}).order("user_id", {ascending:true});
  if (categoryId) {
    const {data:category}=await supabase.from("categories").select("id,kind")
      .eq("id",categoryId).eq("couple_id",membership.couple_id).eq("is_active",true).maybeSingle();
    if(!category||!["expense","both"].includes(category.kind)) redirect("/recorrentes?error=categoria-invalida");
  }
  if (visibility === "shared" && (!members || members.length !== 2 ||
      !Number.isFinite(shareOne) || !Number.isFinite(shareTwo) || shareOne < 0 || shareTwo < 0 ||
      Math.round((shareOne + shareTwo) * 100) !== Math.round(amount * 100))) {
    redirect("/recorrentes?error=divisao-invalida");
  }
  const firstDueDate = initialDueDate(startsOn, dueDay, frequency);
  if (endsOn && endsOn < firstDueDate) redirect("/recorrentes?error=dados-invalidos");

  const values = { description, amount, category_id:categoryId, due_day: dueDay, frequency, starts_on: startsOn, ends_on: endsOn, max_occurrences: maxOccurrences, visibility, status, notes: notes || null };
  if (id) {
    const { error } = await supabase.from("recurring_expenses")
      .update(values).eq("id", id).eq("owner_user_id", user.id);
    if (error) redirect("/recorrentes?error=nao-salvou");

    // Keep the linked upcoming transaction in sync while it is still pending.
    await supabase.from("financial_transactions").update({
      description,
      amount,
      category_id:categoryId,
      notes: notes || `Despesa recorrente · vence todo dia ${dueDay}`,
    }).eq("recurring_expense_id", id).eq("couple_id", membership.couple_id).eq("status", "pending");
  } else {
    const { data: recurring, error: recurringError } = await supabase.from("recurring_expenses")
      .insert({ ...values, couple_id: membership.couple_id, owner_user_id: user.id })
      .select("id").single();

    if (recurringError || !recurring) redirect("/recorrentes?error=nao-salvou");
    if (visibility === "shared" && members?.length === 2) {
      const { error: shareError } = await supabase.from("recurring_expense_shares").insert([
        { couple_id: membership.couple_id, recurring_expense_id: recurring.id, member_user_id: members[0].user_id, planned_amount: shareOne, created_by: user.id },
        { couple_id: membership.couple_id, recurring_expense_id: recurring.id, member_user_id: members[1].user_id, planned_amount: shareTwo, created_by: user.id },
      ]);
      if (shareError) {
        await supabase.from("recurring_expenses").delete().eq("id", recurring.id).eq("owner_user_id", user.id);
        redirect("/recorrentes?error=nao-salvou");
      }
    }

    const { error: transactionError } = await supabase.from("financial_transactions").insert({
      couple_id: membership.couple_id,
      owner_user_id: user.id,
      recurring_expense_id: recurring.id,
      kind: "expense",
      description,
      amount,
      category_id:categoryId,
      occurred_on: firstDueDate,
      due_date: firstDueDate,
      status: "pending",
      visibility,
      notes: notes || `Despesa recorrente · vence todo dia ${dueDay}`,
    });

    if (transactionError) {
      await supabase.from("recurring_expenses").delete()
        .eq("id", recurring.id).eq("owner_user_id", user.id);
      redirect("/recorrentes?error=nao-salvou");
    }
    if (visibility === "shared" && members?.length === 2) {
      const { data: transaction } = await supabase.from("financial_transactions")
        .select("id").eq("recurring_expense_id", recurring.id).eq("couple_id", membership.couple_id).maybeSingle();
      if (transaction) {
        const { error: partsError } = await supabase.from("expense_shares").insert([
          { couple_id: membership.couple_id, transaction_id: transaction.id, member_user_id: members[0].user_id, planned_amount: shareOne, created_by: user.id },
          { couple_id: membership.couple_id, transaction_id: transaction.id, member_user_id: members[1].user_id, planned_amount: shareTwo, created_by: user.id },
        ]);
        if (partsError) {
          await supabase.from("financial_transactions").delete().eq("id", transaction.id).eq("owner_user_id", user.id);
          await supabase.from("recurring_expenses").delete().eq("id", recurring.id).eq("owner_user_id", user.id);
          redirect("/recorrentes?error=nao-salvou");
        }
      }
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
  const id=String(formData.get("id")??"");
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  const {data:membership}=await supabase.from("couple_memberships").select("couple_id").eq("user_id",user.id).maybeSingle();
  if(!membership) redirect("/casal");
  const {error:pendingError}=await supabase.from("financial_transactions").delete()
    .eq("recurring_expense_id",id).eq("couple_id",membership.couple_id).eq("status","pending").eq("owner_user_id",user.id);
  if(pendingError) redirect("/recorrentes?error=nao-salvou");
  const {error}=await supabase.from("recurring_expenses").update({status:"cancelled"})
    .eq("id",id).eq("couple_id",membership.couple_id).eq("owner_user_id",user.id);
  if(error) redirect("/recorrentes?error=nao-salvou");
  redirect("/recorrentes?deleted=1");
}

export async function saveRecurringIncome(formData: FormData) {
  const description = String(formData.get("description") ?? "").trim();
  const amount = Number(String(formData.get("amount") ?? "").replace(",", "."));
  const paymentDay = Number(formData.get("payment_day"));
  const frequency = String(formData.get("frequency") ?? "monthly");
  const startsOn = String(formData.get("starts_on") ?? new Date().toISOString().slice(0,10));
  const endsOn = String(formData.get("ends_on") ?? "").trim() || null;
  const maxOccurrencesRaw = String(formData.get("max_occurrences") ?? "").trim();
  const maxOccurrences = maxOccurrencesRaw ? Number(maxOccurrencesRaw) : null;
  const categoryId = String(formData.get("category_id") ?? "").trim() || null;
  if (!description || description.length > 160 || !Number.isFinite(amount) || amount <= 0 ||
      !Number.isInteger(paymentDay) || paymentDay < 1 || paymentDay > 31 ||
      !["weekly","monthly","yearly"].includes(frequency) || !/^\d{4}-\d{2}-\d{2}$/.test(startsOn) ||
      (endsOn !== null && !/^\d{4}-\d{2}-\d{2}$/.test(endsOn)) ||
      (maxOccurrences !== null && (!Number.isInteger(maxOccurrences) || maxOccurrences < 1))) {
    redirect("/recorrentes?tab=receitas&error=dados-invalidos");
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships").select("couple_id").eq("user_id",user.id).maybeSingle();
  if (!membership) redirect("/casal");
  if(categoryId){
    const {data:category}=await supabase.from("categories").select("id,kind")
      .eq("id",categoryId).eq("couple_id",membership.couple_id).eq("is_active",true).maybeSingle();
    if(!category||!["income","both"].includes(category.kind)) redirect("/recorrentes?tab=receitas&error=categoria-invalida");
  }
  const firstDueDate=initialDueDate(startsOn,paymentDay,frequency);
  if(endsOn&&endsOn<firstDueDate) redirect("/recorrentes?tab=receitas&error=dados-invalidos");
  const {data:recurring,error}=await supabase.from("recurring_incomes").insert({
    couple_id:membership.couple_id, owner_user_id:user.id, description, amount,
    payment_day:paymentDay, category_id:categoryId, frequency, starts_on:startsOn, ends_on:endsOn,
    max_occurrences:maxOccurrences, status:"active"
  }).select("id").single();
  if(error||!recurring) redirect("/recorrentes?tab=receitas&error=nao-salvou");
  const {error:transactionError}=await supabase.from("financial_transactions").insert({
    couple_id:membership.couple_id, owner_user_id:user.id, recurring_income_id:recurring.id,
    kind:"income", description, amount, category_id:categoryId, occurred_on:firstDueDate, status:"pending",
    visibility:"private", notes:"Receita recorrente individual"
  });
  if(transactionError){
    await supabase.from("recurring_incomes").delete().eq("id",recurring.id).eq("owner_user_id",user.id);
    redirect("/recorrentes?tab=receitas&error=nao-salvou");
  }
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
  const id=String(formData.get("id")??"");
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  const {data:membership}=await supabase.from("couple_memberships").select("couple_id").eq("user_id",user.id).maybeSingle();
  if(!membership) redirect("/casal");
  const {error:pendingError}=await supabase.from("financial_transactions").delete()
    .eq("recurring_income_id",id).eq("couple_id",membership.couple_id).eq("status","pending").eq("owner_user_id",user.id);
  if(pendingError) redirect("/recorrentes?tab=receitas&error=nao-salvou");
  const {error}=await supabase.from("recurring_incomes").update({status:"cancelled"})
    .eq("id",id).eq("couple_id",membership.couple_id).eq("owner_user_id",user.id);
  if(error) redirect("/recorrentes?tab=receitas&error=nao-salvou");
  redirect("/recorrentes?tab=receitas&deleted=1");
}


export async function markRecurringIncomeReceived(formData: FormData) {
  const id=String(formData.get("id")??"").trim();
  if(!id) redirect("/recorrentes?tab=receitas&error=nao-salvou");
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  const {data,error}=await supabase.rpc("mark_recurring_income_received",{p_recurring_income_id:id});
  if(error) redirect("/recorrentes?tab=receitas&error=nao-salvou");
  redirect(data?"/recorrentes?tab=receitas&received=1":"/recorrentes?tab=receitas&alreadyReceived=1");
}
