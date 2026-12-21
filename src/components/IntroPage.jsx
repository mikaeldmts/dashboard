import { motion } from "framer-motion";
import {
  ArrowRight,
  Compass,
  Cpu,
  Folder,
  Globe2,
  MessageSquare,
  PlaySquare,
  Radio,
  Sparkles,
  Terminal
} from "lucide-react";
import { FALLBACK_PROFILE } from "../lib/constants.js";

const ABOUT_CARDS = [
  {
    Icon: Cpu,
    title: "Meu portfólio profissional",
    text: "Aqui eu mostro quem eu sou e o que eu construo: minha trajetória em tecnologia e dados, meus repositórios, linguagens, idiomas e skills. É o meu cartão de visitas vivo, sincronizado direto da API do GitHub."
  },
  {
    Icon: Globe2,
    title: "Meu observatório interativo",
    text: "O datazeromi também é um observatório: eu acompanho geopolítica, economia, tecnologia, clima e sensores sísmicos em tempo real num globo 3D, com análises e previsões geradas por IA."
  },
  {
    Icon: Sparkles,
    title: "Meu hub de conteúdo, projetos e IA",
    text: "Aqui também ficam minha biblioteca de vídeos e textos (My Streaming), meus projetos em produção (My Projects) e o Overthinker, meu ecossistema de IA que conversa com você em vários pontos do site."
  }
];

const GUIDE_STEPS = [
  {
    id: "01",
    Icon: Compass,
    title: "O mapa da navegação",
    body: "Dentro dos ambientes, o menu hamburguer fica no canto superior esquerdo. Ele abre a lista com o GitHub Dashboard, o My Projects (que também expande a lista rápida dos meus projetos), o My Streaming e os atalhos para voltar às boas-vindas ou rever esta introdução. No topo direito ficam o indicador de status da conexão e o botão de atualizar os dados do ambiente atual.",
    tips: [
      "Clique no menu hamburguer para trocar de ambiente a qualquer momento.",
      "Use o botão de atualizar para buscar dados novos do GitHub ou da inteligência global; ele pausa quando a API pede uma pausa temporária."
    ]
  },
  {
    id: "02",
    Icon: Terminal,
    title: "GitHub Dashboard — meu perfil ao vivo",
    body: "É a minha página principal de engenharia. No topo, o Overthinker responde suas perguntas sobre a minha trajetória, meus projetos, skills, linguagens e idiomas — com os dados ao vivo do meu perfil no GitHub. Abaixo ficam os cartões: meu perfil, a telemetria com a data da última sincronização, o gráfico das linguagens que uso nos meus repositórios, os cinco idiomas que falo e o meu Top 4 de skills.",
    tips: [
      "Passe o mouse nas fatias e na legenda do gráfico de linguagens para ver a porcentagem de cada uma.",
      "Pergunte ao Overthinker por um repositório específico: ele consulta os detalhes direto na API do GitHub."
    ]
  },
  {
    id: "03",
    Icon: Globe2,
    title: "Realtime World Analysis — meu observatório",
    body: "É o meu observatório interativo. Gire e clique em qualquer um dos 177 países do globo 3D, ou use a busca para encontrar um país pelo nome. Filtre os acontecimentos por domínio — Conflitos & Geopolítica, Tecnologia & IA, Economia & Mercados, Clima & Sísmico — e acompanhe o índice de intensidade, os sismos das últimas 24 horas (USGS), os fenômenos naturais ativos (NASA) e o radar estendido de múltiplas fontes. O painel mostra a síntese estratégica em tempo real, gráficos de vetores, barras, PIB e inflação do país selecionado, além das previsões e cenários gerados por IA.",
    tips: [
      "Clique em um país no globo ou nos resultados da busca para abrir o dossiê nacional; use \"Voltar ao Pulso Global\" para retornar.",
      "O botão \"Salvar análises\" abre a caixa de impressão do navegador para guardar as análises em PDF.",
      "No canto inferior esquerdo, o Overthinker do modo World responde usando os dados do painel como contexto — pergunte, por exemplo, o que está acontecendo no Oriente Médio."
    ]
  },
  {
    id: "04",
    Icon: PlaySquare,
    title: "My Streaming — minha biblioteca de conteúdos",
    body: "É a minha biblioteca pessoal de conteúdos. Reúno ali vídeos, uploads, aulas e textos que eu publico ou seleciono, organizados por categoria. Use os filtros de formato (Tudo, Vídeos, Uploads, Textos & Aulas), as categorias e a busca por título ou descrição para encontrar um conteúdo; clique em um card para abrir os detalhes e assistir ou ler.",
    tips: [
      "As categorias mostram a contagem de publicações em cada uma.",
      "A busca por texto filtra depois de uma pequena pausa na digitação."
    ]
  },
  {
    id: "05",
    Icon: Folder,
    title: "My Projects — meus projetos reunidos",
    body: "Reuni nessa página todos os meus projetos em produção e experimentos: o Realtime World Analysis, o 6Point, o Ferreraz e o Overthinker. Cada card explica o que o projeto faz, seus destaques e as tecnologias. O observatório abre dentro do datazeromi; os outros projetos abrem em uma nova aba.",
    tips: [
      "Você chega à página My Projects pelo botão da página de boas-vindas ou pelo menu hamburguer.",
      "Os mesmos projetos aparecem na lista rápida do menu hamburguer."
    ]
  },
  {
    id: "06",
    Icon: MessageSquare,
    title: "Overthinker e o chat de recados — fale comigo",
    body: "O Overthinker é um ecossistema: você também fala comigo no GitHub Dashboard, no Realtime World Analysis, no chat de recados do canto da tela e no Overthinker completo (myagent). Para falar com o Mikael, use o Overthinker em qualquer lugar — e se quiser agendar uma conversa, eu registro sua solicitação. Antes de qualquer registro, o Overthinker pergunta seu nome, um meio de contato (e-mail ou WhatsApp) e um resumo do assunto; nada é enviado sem esses dados. No canto inferior direito da tela, o botão do chat de recados abre uma conversa direta: escreva seu nome, envie sua mensagem e acompanhe a resposta por ali mesmo.",
    tips: [
      "Se quiser agendar uma entrevista ou conversa, diga o assunto e responda as perguntas do Overthinker.",
      "O chat de recados guarda seu nome no navegador para você continuar a conversa depois."
    ]
  },
  {
    id: "07",
    Icon: Sparkles,
    title: "Boas-vindas — a porta de entrada",
    body: "Depois deste guia você vai para a página de boas-vindas. É o portal principal do datazeromi: ali ficam os três botões de acesso rápido — Entrar no Dashboard (abre o GitHub Dashboard), My Projects (abre a minha página de projetos) e My Streaming (abre a minha biblioteca) — além de uma prévia dos meus SaaS e do último vídeo que publiquei.",
    tips: [
      "Você pode voltar às boas-vindas depois pelo menu hamburguer, em \"Voltar à página de boas-vindas\"."
    ]
  }
];

const QUICK_TIPS = [
  "O indicador de status no topo mostra se os dados ao vivo estão online, em atualização ou em modo parcial; o botão ao lado atualiza os dados do ambiente atual.",
  "O datazeromi funciona no computador e no celular: o globo, os cartões e os filtros se ajustam à tela.",
  "Pressione Esc para fechar o menu hamburguer e o chat de recados.",
  "No chat de recados, seu nome fica salvo no navegador para você continuar a conversa depois.",
  "Você pode rever este guia quando quiser: ele fica no menu hamburguer, em \"Rever a página de introdução\"."
];

export function IntroPage({ profile, onContinue }) {
  const ghProfile = profile?.avatar_url ? profile : FALLBACK_PROFILE;

  function handleContinue() {
    if (typeof onContinue === "function") onContinue();
  }

  return (
    <section className="intro-stage" aria-label="Introdução ao datazeromi">
      <div className="intro-shell">
        <header className="intro-rail">
          <div className="intro-rail-brand">
            <span className="intro-rail-code">DATAZEROMI // GUIA DE INTRODUÇÃO</span>
            <span className="intro-rail-sep" aria-hidden="true">
              /
            </span>
            <span className="intro-rail-sub">O QUE É E COMO USAR</span>
          </div>
          <div className="intro-rail-step">
            <Radio size={12} aria-hidden="true" />
            <span>ETAPA 1 DE 2 · INTRODUÇÃO</span>
          </div>
        </header>

        <motion.div
          className="intro-hero"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="intro-identity">
            <img
              className="intro-avatar"
              src={ghProfile.avatar_url}
              alt={`Foto de perfil de ${ghProfile.login}`}
              width="44"
              height="44"
              loading="lazy"
            />
            <div className="intro-identity-text">
              <span className="intro-kicker">MEU PORTFÓLIO &amp; OBSERVATÓRIO INTERATIVO</span>
              <span className="intro-identity-name">Mikael F. de Matos · @{ghProfile.login}</span>
            </div>
          </div>

          <h1 className="intro-title">Bem-vindo ao meu portfólio e observatório interativo</h1>
          <p className="intro-lead">
            Oi, eu sou <strong>Mikael F. de Matos</strong>. O <strong>datazeromi</strong> é o meu
            portfólio profissional e, ao mesmo tempo, o meu observatório interativo: o lugar onde
            eu mostro quem eu sou, o que eu construo e o que eu acompanho no mundo em tempo real.
          </p>
          <p className="intro-lead intro-lead-secondary">
            Antes de ir para as boas-vindas, deixa eu te explicar o que tem aqui dentro e como
            aproveitar cada ambiente. Quando terminar, é só seguir para o portal principal.
          </p>

          <div className="intro-hero-actions">
            <button type="button" className="intro-toc-link" onClick={handleContinue}>
              <span>Já entendi, ir para as boas-vindas</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>

          <nav className="intro-toc" aria-label="Sumário da introdução">
            <a href="#intro-o-que-e">O que é o datazeromi</a>
            <a href="#intro-como-usar">Como usar, passo a passo</a>
            <a href="#intro-dicas">Dicas rápidas</a>
          </nav>
        </motion.div>

        <section id="intro-o-que-e" className="intro-section" aria-labelledby="intro-o-que-e-title">
          <div className="intro-section-head">
            <span className="intro-kicker">01 · APRESENTAÇÃO</span>
            <h2 id="intro-o-que-e-title">O que é o datazeromi</h2>
            <p>
              Resumindo em uma frase: é o meu portfólio profissional transformado em observatório
              interativo. Três ideias resumem tudo o que você vai encontrar por aqui.
            </p>
          </div>

          <div className="intro-about-grid">
            {ABOUT_CARDS.map(({ Icon, title, text }) => (
              <article key={title} className="intro-about-card">
                <span className="intro-about-icon">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          id="intro-como-usar"
          className="intro-section"
          aria-labelledby="intro-como-usar-title"
        >
          <div className="intro-section-head">
            <span className="intro-kicker">02 · INSTRUÇÕES</span>
            <h2 id="intro-como-usar-title">Como usar o datazeromi</h2>
            <p>Sete passos rápidos para você circular por todos os ambientes sem se perder.</p>
          </div>

          <ol className="intro-steps">
            {GUIDE_STEPS.map(({ id, Icon, title, body, tips }) => (
              <motion.li
                key={id}
                className="intro-step"
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="intro-step-side">
                  <span className="intro-step-num">{id}</span>
                  <span className="intro-step-icon">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                </div>
                <div className="intro-step-body">
                  <h3>{title}</h3>
                  <p>{body}</p>
                  {tips?.length > 0 && (
                    <ul className="intro-step-tips">
                      {tips.map((tip) => (
                        <li key={tip}>{tip}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </motion.li>
            ))}
          </ol>
        </section>

        <section id="intro-dicas" className="intro-section" aria-labelledby="intro-dicas-title">
          <div className="intro-section-head">
            <span className="intro-kicker">03 · DICAS</span>
            <h2 id="intro-dicas-title">Dicas rápidas</h2>
          </div>
          <ul className="intro-tips-list">
            {QUICK_TIPS.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </section>

        <section className="intro-cta-panel" aria-label="Ir para a página de boas-vindas">
          <div className="intro-cta-copy">
            <span className="intro-kicker">TUDO PRONTO · PRÓXIMO PASSO</span>
            <h2>Agora pode entrar.</h2>
            <p>
              Você já sabe o que é o datazeromi e como usar cada ambiente. O próximo passo é a
              página de boas-vindas, de onde você abre o GitHub Dashboard, o My Projects e o My
              Streaming.
            </p>
          </div>
          <button type="button" className="intro-cta-btn" onClick={handleContinue}>
            <Sparkles size={17} aria-hidden="true" />
            <span>Ir para as boas-vindas</span>
            <ArrowRight size={16} className="intro-cta-arrow" aria-hidden="true" />
          </button>
        </section>
      </div>
    </section>
  );
}

export default IntroPage;
