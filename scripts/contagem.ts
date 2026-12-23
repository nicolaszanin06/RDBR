/**
 * Contagem de visitas da Vercel (Web Analytics), sem cookies. Entra em todas as páginas, só na montagem feita pela Vercel.
 * Corta o que vem depois do "?" (filtros, trecho aberto e posição do mapa) antes de enviar.
 */
export const CONTAGEM = process.env.VERCEL
  ? `<script>window.va=function(){(window.vaq=window.vaq||[]).push(arguments)};va("beforeSend",function(e){return Object.assign({},e,{url:e.url.split(/[?#]/)[0]})})</script>
    <script defer src="/_vercel/insights/script.js"></script>
  `
  : "";
