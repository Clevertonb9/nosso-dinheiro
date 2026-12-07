import Link from "next/link";
import { signIn, signUp } from "./actions";

type Props = { searchParams: Promise<{ error?: string; message?: string; next?: string }> };

const errors: Record<string, string> = {
  "preencha-os-campos": "Informe seu e-mail e sua senha.",
  "nao-foi-possivel-entrar": "Não foi possível entrar. Confira os dados e tente novamente.",
  "senha-minimo-8": "A senha precisa ter pelo menos 8 caracteres.",
  "nao-foi-possivel-criar-conta": "Não foi possível criar a conta. Verifique o e-mail e tente novamente.",
  "confirmacao-invalida": "O link de confirmação é inválido ou expirou. Solicite um novo cadastro ou tente entrar novamente."
};

export default async function LoginPage({ searchParams }: Props) {
  const params = await searchParams;
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link href="/" className="auth-brand"><span className="brand-mark">N</span><span>nosso <b>dinheiro</b></span></Link>
        <div className="auth-intro">
          <div className="eyebrow">FINANÇAS A DOIS, COM LEVEZA</div>
          <h1>Bom ter vocês por aqui.</h1>
          <p>Entrem na conta para organizar as finanças individuais e compartilhadas.</p>
        </div>
        {params.error && <p className="auth-alert error">{errors[params.error] ?? "Ocorreu um erro. Tente novamente."}</p>}
        {params.message && <p className="auth-alert success">Conta criada. Confira seu e-mail para confirmar o cadastro.</p>}
        <form action={signIn} className="auth-form">
          <input type="hidden" name="next" value={params.next ?? "/"} />
          <label htmlFor="email">E-mail</label>
          <input id="email" name="email" type="email" placeholder="voce@email.com" autoComplete="email" required />
          <label htmlFor="password">Senha</label>
          <input id="password" name="password" type="password" placeholder="Sua senha" autoComplete="current-password" required />
          <button type="submit" className="auth-submit">Entrar na minha conta <span>→</span></button>
        </form>
        <div className="auth-divider"><span>ou crie seu acesso</span></div>
        <form id="signup" action={signUp} className="auth-form signup-form">
          <label htmlFor="new-email">E-mail para cadastro</label>
          <input id="new-email" name="email" type="email" placeholder="voce@email.com" autoComplete="email" required />
          <label htmlFor="new-password">Crie uma senha</label>
          <input id="new-password" name="password" type="password" placeholder="Mínimo de 8 caracteres" minLength={8} autoComplete="new-password" required />
          <button type="submit" className="auth-secondary">Criar minha conta</button>
        </form>
        <p className="auth-note">Cada parceiro terá seu próprio acesso. O espaço compartilhado do casal será configurado após a entrada.</p>
      </section>
    </main>
  );
}
