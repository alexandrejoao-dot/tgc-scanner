import { autorizarCron, exigirSessao } from '../lib/auth.js';
import { getSupabase } from '../lib/supabase.js';
import { avaliarAlertas } from '../lib/alertas.js';
import { chavePublica, enviar, notificarPendentes } from '../lib/push.js';

// GET             -> cron da manhã (CRON_SECRET): avalia e envia o resumo.
// POST {}         -> guarda a subscrição deste dispositivo.
// POST {teste}    -> notificação de teste.
// DELETE          -> remove a subscrição deste dispositivo.
export default async function handler(req, res) {
  if (req.method === 'GET') {
    if (!autorizarCron(req)) {
      res.status(401).json({ erro: 'Não autorizado.' });
      return;
    }
  } else if (!exigirSessao(req, res)) return;

  try {
    const supabase = getSupabase();
    if (req.method === 'GET') {
      const novos = await avaliarAlertas(supabase);
      res.status(200).json({ novos, ...(await notificarPendentes(supabase)) });
      return;
    }
    if (req.method === 'POST' && req.body?.teste) {
      const r = await enviar(supabase, { titulo: 'TCG Portfolio', texto: 'As notificações estão a funcionar.' });
      if (r.enviadas) res.status(200).json(r);
      else res.status(502).json({ erro: 'Não consegui enviar. Desativa e volta a ativar as notificações.' });
      return;
    }
    if (req.method === 'POST') {
      const { endpoint, keys } = req.body?.subscricao || {};
      if (!chavePublica() || !/^https:\/\//.test(endpoint || '') || !keys?.p256dh || !keys?.auth) {
        res.status(400).json({ erro: 'Subscrição inválida.' });
        return;
      }
      const { error } = await supabase
        .from('subscricoes_push')
        .upsert({ endpoint, p256dh: String(keys.p256dh), auth: String(keys.auth) });
      if (error) throw new Error(error.message);
      res.status(201).json({ ativo: true });
      return;
    }
    if (req.method === 'DELETE') {
      const { error } = await supabase.from('subscricoes_push').delete().eq('endpoint', req.body?.endpoint || '');
      if (error) throw new Error(error.message);
      res.status(200).json({ ativo: false });
      return;
    }
    res.status(405).json({ erro: 'Método não permitido' });
  } catch (err) {
    console.error('Erro nas notificações:', err);
    res.status(500).json({ erro: 'Não foi possível tratar das notificações agora.' });
  }
}
