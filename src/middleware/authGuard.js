import { supabase } from '../utils/supabaseClient.js';

export async function authGuard(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: true, message: 'Missing or invalid Authorization header', status: 401 });
  }

  const token = authHeader.slice(7);

  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data?.user) {
    return res.status(401).json({ error: true, message: 'Invalid or expired token', status: 401 });
  }

  req.user = data.user;
  next();
}
