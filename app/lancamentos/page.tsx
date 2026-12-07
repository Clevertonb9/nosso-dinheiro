import Link from "next/link";
import MobileNav from "@/app/components/mobile-nav";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createTransaction, deleteTransaction, editTransaction, markTransactionPaid } from "./actions";
import { saveCategory } from "@/app/categorias/actions";
import SharedExpenseSplit from "./shared-expense-split";

type Props = { searchParams: Promise<{ error?: string; saved?: string; deleted?: string; paid?: string; tipo?: string; modo?: string; scope?: string; proximos?: string; savedCategory?: string; edited?: string }> };
const errors: Record<string, string> = {
  "dados-invalidos": "Confira os campos e a divisão: a soma das partes precisa ser igual ao total.",
  "casal-incompleto": "Vincule a segunda pessoa antes de criar uma despesa compartilhada.",
  "categoria-invalida": "Escolha uma categoria válida para este tipo de lançamento.",
  "nao-foi-possivel-salvar": "Não foi possível salvar. Verifique sua conexão e tente novamente.",
  "nao-foi-possivel-excluir": "Não foi possível excluir este lançamento.",
  "nao-foi-possivel-atualizar": "Não foi possível atualizar o pagamento.",
  "use-configuracoes-recorrentes": "Para remover uma recorrência, use a aba Recorrentes. Assim, o agendamento e o histórico permanecem consistentes.",
};
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const categoryIcons=["🛒","🏠","🎬","🍕","🚗","💊","💅","🐾","🎁","💰","✨","💻","🛍️","📚","☕","🐶","💛","🎮"];
const categoryColors=["#FFD93D","#6CB4EE","#FF9FB2","#9AD29A","#A99BEA","#FFA45B","#C5A3FF","#D6EBFF"];

export default async function TransactionsPage({ searchParams }: Props) {
  const params = await searchParams;
  const salaryMode = params.tipo === "salario";
  const upcomingMode = params.proximos === "7";
  const scopeMode = params.scope === "personal" || params.scope === "shared";
  const listMode = upcomingMode || scopeMode;
  const chooserMode = !salaryMode && !params.tipo && !params.modo && !listMode;
  const fixedKind = salaryMode || params.tipo === "receita" ? "income" : params.modo === "avulso" || params.tipo === "despesa" ? "expense" : null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("couple_memberships").select("couple_id").eq("user_id", user.id).maybeSingle();
  if (!membership) redirect("/casal");
  const today = new Intl.DateTimeFormat("en-CA", {timeZone:"America/Sao_Paulo"}).format(new Date());
  const [year,month,day] = today.split("-").map(Number);
  const nextWeek = new Date(Date.UTC(year,month-1,day+7)).toISOString().slice(0,10);
  let rowsQuery = supabase.from("financial_transactions")
    .select("id,kind,description,amount,occurred_on,status,visibility,notes,owner_user_id,category_id,recurring_expense_id,recurring_income_id")
    .eq("couple_id",membership.couple_id);
  if (fixedKind) rowsQuery = rowsQuery.eq("kind",fixedKind);
  if (params.modo === "avulso") rowsQuery = rowsQuery.is("recurring_expense_id",null);
  if (scopeMode) rowsQuery = rowsQuery.eq("kind","expense");
  if (params.scope === "personal") rowsQuery = rowsQuery.eq("visibility","private").eq("owner_user_id",user.id);
  if (params.scope === "shared") rowsQuery = rowsQuery.eq("visibility","shared");
  if (upcomingMode) {
    rowsQuery = rowsQuery.eq("kind","expense").eq("status","pending")
      .gte("occurred_on",today).lte("occurred_on",nextWeek)
      .order("occurred_on",{ascending:true});
  } else {
    rowsQuery = rowsQuery.order("occurred_on",{ascending:false}).limit(50);
  }
  const {data:rows} = await rowsQuery;
  const [{ data: categories }, { data: members }] = await Promise.all([
    supabase.from("categories").select("id,name,kind,icon,color").eq("couple_id", membership.couple_id).eq("is_active",true).in("kind", [fixedKind ?? "expense", "both"]).order("name"),
    supabase.from("couple_memberships").select("user_id,joined_at").eq("couple_id", membership.couple_id).order("joined_at", { ascending: true }).order("user_id", { ascending: true }),
  ]);
  const memberIds = (members ?? []).map((m) => m.user_id);
  const { data: memberProfiles } = memberIds.length ? await supabase.from("profiles").select("id,display_name").in("id", memberIds) : { data: [] };
  const memberNames = memberIds.map((id, index) => memberProfiles?.find((profile) => profile.id === id)?.display_name || `Pessoa ${index + 1}`);
  const categoryIds=[...new Set((rows??[]).map(item=>item.category_id).filter(Boolean))] as string[];
  const sharedRowIds=(rows??[]).filter(item=>item.kind==="expense"&&item.visibility==="shared").map(item=>item.id);
  const [{data:rowCategories},{data:rowShares},{data:allCategories}]=await Promise.all([
    categoryIds.length?supabase.from("categories").select("id,name,icon").in("id",categoryIds):Promise.resolve({data:[]}),
    sharedRowIds.length?supabase.from("expense_shares").select("transaction_id,member_user_id,planned_amount").in("transaction_id",sharedRowIds):Promise.resolve({data:[]}),
    supabase.from("categories").select("id,name,icon,kind,is_active").eq("couple_id",membership.couple_id).order("name")
  ]);

  const title = upcomingMode ? "Próximas contas a vencer" : params.scope === "personal" ? "Meus gastos 🔒" : params.scope === "shared" ? "Nosso 💛" : salaryMode ? "Meu salário" : fixedKind === "income" ? "Receitas" : fixedKind === "expense" ? "Despesa avulsa" : "Lançamentos";
  const subtitle = upcomingMode ? "Despesas pendentes com vencimento entre hoje e os próximos sete dias." : params.scope === "personal" ? "Somente suas despesas pessoais. Os gastos pessoais do parceiro não aparecem." : params.scope === "shared" ? "Despesas que pertencem aos dois e podem ser vistas por ambos." : salaryMode ? "Registre sua renda individual com privacidade." : fixedKind === "income" ? "Suas receitas individuais, visíveis somente para você." : fixedKind === "expense" ? "Registre um gasto único, sem repetição mensal." : "Organize as entradas e saídas do dinheiro do casal.";

  return <main className="transactions-page"><div className="transactions-wrap">
    <header className="transactions-topbar">
      <Link className="auth-brand" href="/"><span className="brand-mark">N</span><span>nosso <b>dinheiro</b></span></Link>
      <Link className="transactions-back" href="/">← Voltar ao painel</Link>
    </header>
    <section className="transactions-heading"><div><div className="couple-kicker">CONTROLE FINANCEIRO</div><h1>{title}</h1><p>{subtitle}</p></div>
      {!chooserMode && <a className="transactions-back transactions-return" href="/lancamentos">Ver todos os lançamentos</a>}
    </section>
    {params.error && <div className="auth-alert error">{errors[params.error] ?? "Ocorreu um erro."}</div>}
    {params.saved && <div className="auth-alert success">Lançamento salvo com sucesso.</div>}
    {params.deleted && <div className="auth-alert success">Lançamento excluído com sucesso.</div>}
    {params.paid && <div className="auth-alert success">Despesa marcada como paga. O saldo e o gráfico foram atualizados.</div>}{params.savedCategory && <div className="auth-alert success">Categoria criada e adicionada às opções deste lançamento. 💛</div>}{params.edited && <div className="auth-alert success">Lançamento atualizado. 💛</div>}

    {chooserMode ? <section className="launch-options-section">
      <div className="section-heading"><span className="couple-box-label">NOVO REGISTRO</span><h2>O que deseja adicionar?</h2><p>Escolha uma opção para abrir o formulário correspondente.</p></div>
      <div className="launch-options-grid">
        <a className="launch-option expense-option" href="/lancamentos?modo=avulso"><span className="launch-option-icon">−</span><span className="launch-option-copy"><strong>Despesa avulsa</strong><small>Um gasto pontual, como compras ou lazer.</small></span><span className="launch-option-arrow">→</span></a>
        <a className="launch-option recurring-option" href="/recorrentes"><span className="launch-option-icon">↻</span><span className="launch-option-copy"><strong>Despesa recorrente</strong><small>Contas que se repetem todo mês.</small></span><span className="launch-option-arrow">→</span></a>
        <a className="launch-option income-option" href="/lancamentos?tipo=receita"><span className="launch-option-icon">＋</span><span className="launch-option-copy"><strong>Outra receita</strong><small>Renda extra, reembolso ou recebimento.</small></span><span className="launch-option-arrow">→</span></a>
        <a className="launch-option salary-option" href="/lancamentos?tipo=salario"><span className="launch-option-icon">▤</span><span className="launch-option-copy"><strong>Meu salário</strong><small>Registre sua renda individual e privada.</small></span><span className="launch-option-arrow">→</span></a>
      </div>
    </section> : !listMode && <section className="launch-form-card">
      <div className="launch-form-heading"><div className="launch-form-symbol">{salaryMode ? "▤" : fixedKind === "income" ? "＋" : "−"}</div><div><span className="couple-box-label">{salaryMode ? "RENDA INDIVIDUAL" : fixedKind === "income" ? "ENTRADA DE DINHEIRO" : "SAÍDA DE DINHEIRO"}</span><h2>{salaryMode ? "Adicionar meu salário" : fixedKind === "income" ? "Adicionar receita" : "Adicionar despesa avulsa"}</h2></div></div>
      {salaryMode && <p className="salary-private-note">🔒 Este registro é individual e fica visível somente para você.</p>}
      <form action={createTransaction} className="auth-form transaction-form launch-form">
        {fixedKind && <input type="hidden" name="fixed_kind" value={fixedKind} />}
        {salaryMode && <input type="hidden" name="salary_mode" value="1" />}
        <div className="launch-field launch-field-wide"><label htmlFor="description">Descrição</label><input id="description" name="description" placeholder={salaryMode ? "Salário" : fixedKind === "income" ? "Ex.: Renda extra, reembolso..." : "Ex.: Supermercado, farmácia..."} defaultValue={salaryMode ? "Salário" : ""} maxLength={160} required /></div>
        {fixedKind==="expense"&&!salaryMode?<SharedExpenseSplit firstName={memberNames[0]??"Pessoa 1"} secondName={memberNames[1]??"Pessoa 2"} currentIndex={Math.max(0,memberIds.indexOf(user.id))}/>:<div className="launch-field"><label htmlFor="amount">Valor (R$)</label><input id="amount" name="amount" type="number" min="0.01" step="0.01" placeholder="0,00" required /></div>}
        <div className="launch-field"><label htmlFor="occurred_on">Data do lançamento</label><input id="occurred_on" name="occurred_on" type="date" defaultValue={today} required /></div>
        <div className="launch-field"><label htmlFor="category_id">Categoria</label><select id="category_id" name="category_id" required defaultValue={salaryMode?(categories??[]).find(category=>category.name.toLocaleLowerCase("pt-BR")==="salário"||category.name.toLocaleLowerCase("pt-BR")==="salario")?.id??"":(categories??[])[0]?.id??""}><option value="" disabled>Escolha uma categoria</option>{(categories ?? []).map((category) => <option key={category.id} value={category.id}>{category.icon ?? "💛"} {category.name}</option>)}</select></div>
        {fixedKind === "expense" && !salaryMode && <div className="launch-field"><label htmlFor="visibility">Tipo de despesa</label><select id="visibility" name="visibility" defaultValue="private"><option value="private">Pessoal 🔒</option><option value="shared">Compartilhado 💛</option></select></div>}
        
        <div className="launch-field"><label htmlFor="status">Situação</label><select id="status" name="status" defaultValue="paid"><option value="paid">{fixedKind === "income" ? "Recebido" : "Pago"}</option><option value="pending">Pendente</option></select></div>

        <div className="launch-field launch-field-wide"><a className="card-link" href="/categorias">+ Nova categoria / Gerenciar categorias</a></div>
        <div className="launch-field launch-field-wide"><label htmlFor="notes">Observações <span>(opcional)</span></label><textarea id="notes" name="notes" rows={3} placeholder="Adicione algum detalhe, se necessário..." /></div>
        <div className="launch-form-footer launch-field-wide"><a className="launch-cancel" href="/lancamentos">Cancelar</a><button className="auth-submit" type="submit">Salvar lançamento <span>→</span></button></div>
      </form>
    </section>}

    {!chooserMode && !listMode && <details className="category-inline-creator">
      <summary>＋ Criar categoria sem sair desta tela</summary>
      <form action={saveCategory} className="category-inline-form">
        <label>Nome da categoria<input name="name" maxLength={60} placeholder="Ex.: Academia, Viagem..." required/></label>
        <label>Tipo<select name="kind" defaultValue={fixedKind==="income"?"income":"expense"}><option value="expense">Despesa</option><option value="income">Receita</option><option value="both">Ambos</option></select></label>
        <label>Ícone<select name="icon" defaultValue="💛">{categoryIcons.map(icon=><option key={icon} value={icon}>{icon}</option>)}</select></label>
        <label>Cor<select name="color" defaultValue="#FFD93D">{categoryColors.map(color=><option key={color} value={color}>{color}</option>)}</select></label>
        <input type="hidden" name="return_to" value={salaryMode?"/lancamentos?tipo=salario":fixedKind==="income"?"/lancamentos?tipo=receita":"/lancamentos?modo=avulso"}/>
        <button className="launch-action-button" type="submit">Salvar categoria</button>
      </form>
      <a className="card-link" href="/categorias">Gerenciar todas as categorias</a>
    </details>}

    <section className="launch-history-card">
      <div className="launch-history-heading"><div><span className="couple-box-label">ACOMPANHAMENTO</span><h2>{upcomingMode?"Contas dos próximos 7 dias":"Histórico de movimentações"}</h2><p>{upcomingMode?"Despesas pessoais suas e despesas compartilhadas, organizadas por vencimento.":"Seus últimos 50 lançamentos, do mais recente ao mais antigo."}</p></div><span className="launch-count">{rows?.length ?? 0} registros</span></div>
      {!rows?.length ? <div className="launch-empty"><span>↗</span><strong>{upcomingMode?"Nenhuma conta nos próximos 7 dias. 💛":"Nenhuma movimentação por enquanto"}</strong><p>{upcomingMode?"Quando houver uma despesa próxima do vencimento, ela aparecerá aqui.":"Quando você adicionar uma receita ou despesa, ela aparecerá aqui."}</p></div> :
        <div className="launch-history-list">{rows.map((item) => <article className="launch-history-item" key={item.id}>
          <div className={"launch-history-icon " + (item.kind === "income" ? "income" : "expense")}>{item.kind === "income" ? "↗" : "↘"}</div>
          <div className="launch-history-info"><strong>{item.description}</strong><span>{new Date(item.occurred_on + "T12:00:00").toLocaleDateString("pt-BR")} <i>·</i> {item.visibility === "private" ? "Privado" : "Compartilhado"}</span>
          {(rowCategories??[]).find(category=>category.id===item.category_id)&&<small>{(rowCategories??[]).find(category=>category.id===item.category_id)?.icon} {(rowCategories??[]).find(category=>category.id===item.category_id)?.name}</small>}
          {item.kind==="expense"&&item.visibility==="shared"&&(rowShares??[]).some(part=>part.transaction_id===item.id)&&<small>Divisão: {(rowShares??[]).filter(part=>part.transaction_id===item.id).map(part=>`${memberProfiles?.find(profile=>profile.id===part.member_user_id)?.display_name??"Pessoa"} ${money.format(Number(part.planned_amount))}`).join(" • ")} de {money.format(Number(item.amount))}</small>}
          {item.notes && <small>{item.notes}</small>}</div>
          <div className="launch-history-amount"><strong className={item.kind === "income" ? "income" : "expense"}>{item.kind === "income" ? "+" : "−"} {money.format(Number(item.amount))}</strong><span className={"launch-status " + (item.status === "paid" ? "is-paid" : "is-pending")}>{item.status === "paid" ? (item.kind === "income" ? "Recebido" : "Pago") : "Pendente"}</span></div>
          <div className="launch-history-actions">
            {item.owner_user_id===user.id&&!item.recurring_expense_id&&!item.recurring_income_id&&<details className="transaction-edit"><summary>Editar</summary><form action={editTransaction} className="transaction-edit-form">
              <input type="hidden" name="id" value={item.id}/>
              <input type="hidden" name="return_to" value={upcomingMode?"/lancamentos?proximos=7":params.scope?"/lancamentos?scope="+params.scope:fixedKind==="income"?"/lancamentos?tipo=receita":"/lancamentos"}/>
              <label>Descrição<input name="description" maxLength={160} defaultValue={item.description} required/></label>
              <label>Valor (R$)<input name="amount" type="number" min="0.01" step="0.01" defaultValue={Number(item.amount).toFixed(2)} required/></label>
              <label>Data<input name="occurred_on" type="date" defaultValue={item.occurred_on} required/></label>
              <label>Categoria<select name="category_id" defaultValue={item.category_id??""}><option value="">Sem categoria</option>{(allCategories??[]).filter(cat=>(cat.kind===item.kind||cat.kind==="both")&&(cat.is_active||cat.id===item.category_id)).map(cat=><option key={cat.id} value={cat.id}>{cat.icon} {cat.name}{cat.is_active?"":" · Arquivada"}</option>)}</select></label>
              <label>Status<select name="status" defaultValue={item.status}><option value="paid">{item.kind==="income"?"Recebido":"Pago"}</option><option value="pending">Pendente</option></select></label>
              {item.kind==="expense"&&item.visibility==="shared"&&<div className="launch-split-grid">
                <label>{memberNames[0]??"Pessoa 1"} (R$)<input name="share_one" type="number" min="0" step="0.01" defaultValue={Number((rowShares??[]).find(part=>part.transaction_id===item.id&&part.member_user_id===memberIds[0])?.planned_amount??0).toFixed(2)}/></label>
                <label>{memberNames[1]??"Pessoa 2"} (R$)<input name="share_two" type="number" min="0" step="0.01" defaultValue={Number((rowShares??[]).find(part=>part.transaction_id===item.id&&part.member_user_id===memberIds[1])?.planned_amount??0).toFixed(2)}/></label>
              </div>}
              <button className="launch-action-button mark-paid" type="submit">Salvar alterações</button>
            </form></details>}
            {item.kind === "expense" && item.status === "pending" && <form action={markTransactionPaid}><input type="hidden" name="id" value={item.id} /><button className="launch-action-button mark-paid" type="submit">Marcar como paga</button></form>}
            {!item.recurring_expense_id&&!item.recurring_income_id&&<form action={deleteTransaction}><input type="hidden" name="id" value={item.id} /><button className="launch-action-button delete-launch" type="submit">Excluir</button></form>}
          </div>
        </article>)}</div>}
    </section>
  </div><MobileNav active={params.scope === "personal" ? "personal" : params.scope === "shared" ? "shared" : fixedKind === "income" ? "income" : "add"}/>
  </main>;
}