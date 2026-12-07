import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createCouple, createInvite, joinCouple } from "./actions";

type Props = {
  searchParams: Promise<{ error?: string; invite?: string; created?: string }>;
};

const errors: Record<string, string> = {
  "nome-obrigatorio": "Informe um nome para o espaço.",
  "nao-foi-possivel-criar": "Não foi possível criar o espaço financeiro.",
  "espaco-nao-encontrado": "Não encontramos um espaço criado por esta conta.",
  "nao-foi-possivel-gerar-convite": "Não foi possível gerar o convite.",
  "codigo-invalido": "Digite um código válido com 12 caracteres.",
  "codigo-invalido-ou-expirado": "Código inválido, expirado ou já utilizado.",
};

export default async function CouplePage({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase
    .from("couple_memberships")
    .select("couple_id, role")
    .eq("user_id", user.id)
    .maybeSingle();

  let coupleName = "";
  let memberCount = 0;

  if (membership?.couple_id) {
    const [{ data: couple }, { count }] = await Promise.all([
      supabase.from("couples").select("name").eq("id", membership.couple_id).maybeSingle(),
      supabase.from("couple_memberships").select("*", { count: "exact", head: true }).eq("couple_id", membership.couple_id),
    ]);
    coupleName = couple?.name ?? "Espaço financeiro";
    memberCount = count ?? 0;
  }

  return (
    <main className="couple-page">
      <section className="couple-panel">
        <Link className="auth-brand" href="/"> <span className="brand-mark">N</span> nosso <b>dinheiro</b></Link>
        <div className="couple-kicker">ESPAÇO COMPARTILHADO</div>
        <h1>Organizem a vida financeira juntos.</h1>
        <p className="couple-lead">Cada um acessa com sua própria conta. As despesas compartilhadas ficam disponíveis para os dois.</p>

        {params.error && <div className="auth-alert error">{errors[params.error] ?? "Ocorreu um erro. Tente novamente."}</div>}
        {params.created && <div className="auth-alert success">Espaço financeiro criado. Agora convide a outra pessoa.</div>}

        {membership ? (
          <div className="couple-box">
            <div className="couple-box-label">SEU ESPAÇO</div>
            <h2>{coupleName}</h2>
            <p>{memberCount} de 2 participantes vinculados</p>
            {memberCount < 2 ? (
              <form action={createInvite}>
                <button className="auth-submit" type="submit">Gerar código de convite <span>→</span></button>
              </form>
            ) : (
              <div className="auth-alert success">Os dois participantes já estão conectados.</div>
            )}
            {params.invite && (
              <div className="invite-code">
                <span>CÓDIGO DE CONVITE · VÁLIDO POR 24 HORAS</span>
                <strong>{params.invite}</strong>
                <p>Envie este código para a outra pessoa. Ela deve entrar na própria conta e informar o código nesta tela.</p>
              </div>
            )}
          </div>
        ) : (
          <div className="couple-box">
            <div className="couple-box-label">PRIMEIRO ACESSO</div>
            <h2>Criar espaço financeiro</h2>
            <p>Escolha um nome para identificar as finanças de vocês.</p>
            <form action={createCouple} className="auth-form">
              <label htmlFor="name">Nome do espaço</label>
              <input id="name" name="name" placeholder="Ex.: Nossa casa" maxLength={80} required />
              <button className="auth-submit" type="submit">Criar espaço <span>→</span></button>
            </form>
          </div>
        )}

        {!membership && <div className="couple-divider">OU</div>}
        {!membership && (
          <div className="couple-box">
            <div className="couple-box-label">JÁ RECEBEU UM CONVITE?</div>
            <h2>Entrar com código</h2>
            <p>Peça o código de 12 caracteres à pessoa que criou o espaço.</p>
            <form action={joinCouple} className="auth-form">
              <label htmlFor="code">Código de convite</label>
              <input id="code" name="code" placeholder="Ex.: A1B2C3D4E5F6" minLength={12} maxLength={12} required />
              <button className="auth-submit" type="submit">Entrar no espaço <span>→</span></button>
            </form>
          </div>
        )}
        <Link className="couple-back" href="/">Voltar ao início</Link>
      </section>
    </main>
  );
}
