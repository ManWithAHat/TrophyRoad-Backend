import { supabase } from '../utils/supabaseClient.js';
import { successResponse, listResponse, notFound } from '../utils/helpers.js';

export async function listMyMedals(req, res, next) {
  try {
    const { data, error } = await supabase
      .from('medals')
      .select('*')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    return listResponse(res, data);
  } catch (err) {
    next(err);
  }
}

export async function getMedal(req, res, next) {
  try {
    const { id } = req.params;

    const { data, error } = await supabase
      .from('medals')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) return notFound(res, 'Medal');

    return successResponse(res, data);
  } catch (err) {
    next(err);
  }
}

export async function getUserMedals(req, res, next) {
  try {
    const { username } = req.params;

    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id')
      .eq('username', username)
      .single();

    if (userError || !user) return notFound(res, 'User');

    const { data, error } = await supabase
      .from('medals')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    return listResponse(res, data);
  } catch (err) {
    next(err);
  }
}
