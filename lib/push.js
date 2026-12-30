// Notificações push (Web Push com chaves VAPID).
import * as webpush from 'web-push';
import { lerAlertas } from './alertas.js';

const LINHAS_NO_RESUMO = 4;

function verificar({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

export const chavePublica = () => process.env.VAPID_PUBLIC_KEY || null;

// Envia a todos os dispositivos e esquece os que já não existem.
export async function enviar(supabase, mensagem) {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) throw new Error('Chaves VAPID não configuradas.');
  const vapidDetails = { subject: VAPID_SUBJECT, publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY };
  const dispositivos = verificar(await supabase.from('subscricoes_push').select('*'));
  let enviadas = 0;
  await Promise.all(
    dispositivos.map(async (d) => {
      try {
        await webpush.sendNotification(
          { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
          JSON.stringify(mensagem),
          { vapidDetails, TTL: 86400, timeout: 8000 }
        );
        enviadas++;
      } catch (err) {
        console.error('Falha ao notificar:', err.statusCode ?? '', err.body || err.message);
        if (err.statusCode === 404 || err.statusCode === 410) {
          verificar(await supabase.from('subscricoes_push').delete().eq('endpoint', d.endpoint));
        }
      }
    })
  );
  return { dispositivos: dispositivos.length, enviadas };
}

// Uma única notificação por dia, com o resumo do que ainda não foi avisado.
export function resumoAlertas(alertas) {
  if (alertas.length === 1) return { titulo: alertas[0].carta.nome, texto: alertas[0].texto };
  const linhas = alertas.slice(0, LINHAS_NO_RESUMO).map((a) => `${a.carta.nome}: ${a.texto}`);
  const resto = alertas.length - linhas.length;
  if (resto) linhas.push(`e mais ${resto}`);
  return { titulo: `${alertas.length} alertas no portefólio`, texto: linhas.join('\n') };
}

export async function notificarPendentes(supabase) {
  const alertas = await lerAlertas(supabase, { porNotificar: true });
  if (!alertas.length) return { alertas: 0, dispositivos: 0, enviadas: 0 };
  const resultado = await enviar(supabase, resumoAlertas(alertas));
  if (resultado.enviadas) {
    for (let i = 0; i < alertas.length; i += 100) {
      verificar(
        await supabase.from('alertas').update({ notificado_em: new Date().toISOString() })
          .in('id', alertas.slice(i, i + 100).map((a) => a.id))
      );
    }
  }
  return { alertas: alertas.length, ...resultado };
}
