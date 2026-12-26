// Projetos exibidos na seção "O que está no ar agora" da página de
// boas-vindas. O painel admin escolhe quais ficam visíveis e em que ordem.
// Sem linha salva no banco, todos aparecem na ordem padrão do catálogo.

import { dbQuery } from "./db.js";

export const WELCOME_PROJECTS = [
  {
    id: "6point",
    name: "6Point",
    url: "https://6point.vercel.app",
    host: "6point.vercel.app",
    preview: true
  },
  {
    id: "ferreraz",
    name: "Toca do Coelho",
    url: "https://tocadocoelho.vercel.app",
    host: "tocadocoelho.vercel.app",
    preview: true
  },
  {
    id: "myagent",
    name: "Leak & Muza",
    url: "https://myagent-mikael.vercel.app/",
    host: "myagent-mikael.vercel.app",
    // O myagent bloqueia incorporação (frame-ancestors 'none'): o card usa
    // um visual próprio em vez do iframe.
    preview: false
  }
];

const CATALOG_ORDER = new Map(WELCOME_PROJECTS.map((project, index) => [project.id, index]));

export function defaultWelcomeProjects() {
  return WELCOME_PROJECTS.map((project, index) => ({
    ...project,
    visible: true,
    position: index
  }));
}

/** Projetos com visibilidade e ordem atuais (banco mesclado ao catálogo). */
export async function listWelcomeProjects() {
  const rows = await dbQuery(`SELECT project_id, visible, position FROM welcome_projects`);
  const byId = new Map(rows.map((row) => [row.project_id, row]));

  const merged = WELCOME_PROJECTS.map((project, index) => {
    const row = byId.get(project.id);
    return {
      ...project,
      visible: row ? Boolean(row.visible) : true,
      position: row ? Number(row.position) || 0 : index
    };
  });

  merged.sort(
    (a, b) =>
      a.position - b.position || CATALOG_ORDER.get(a.id) - CATALOG_ORDER.get(b.id)
  );
  return merged;
}

/** Só os projetos visíveis, na ordem configurada (resposta pública). */
export async function listPublicWelcomeProjects() {
  const all = await listWelcomeProjects();
  return all
    .filter((project) => project.visible)
    .map(({ id, name, url, host, preview }) => ({ id, name, url, host, preview }));
}

/**
 * Salva a seleção do painel. Recebe a lista completa de projetos do catálogo
 * com `visible` e `position`; ids desconhecidos ou repetidos são recusados.
 */
export async function saveWelcomeProjects(items) {
  if (!Array.isArray(items)) return { error: "Lista de projetos inválida." };

  const seen = new Set();
  const clean = [];
  for (const item of items) {
    const id = String(item?.id ?? "").trim();
    if (!CATALOG_ORDER.has(id)) return { error: "Projeto desconhecido." };
    if (seen.has(id)) return { error: "Projeto repetido na lista." };
    seen.add(id);
    const parsedPosition = Number.parseInt(String(item?.position ?? clean.length), 10);
    clean.push({
      id,
      visible: item?.visible !== false,
      position: Number.isFinite(parsedPosition) ? parsedPosition : clean.length
    });
  }
  if (!clean.length) return { error: "Envie ao menos um projeto." };

  for (const [index, project] of WELCOME_PROJECTS.entries()) {
    const provided = clean.find((item) => item.id === project.id);
    const visible = provided ? provided.visible : false;
    const position = provided ? provided.position : 100 + index;

    await dbQuery(
      `INSERT INTO welcome_projects (project_id, visible, position, atualizado_em)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (project_id) DO UPDATE
         SET visible = EXCLUDED.visible,
             position = EXCLUDED.position,
             atualizado_em = now()`,
      [project.id, visible, position]
    );
  }

  return { projects: await listWelcomeProjects() };
}
