import { supabase } from '../utils/supabaseClient.js';
import { successResponse, notFound } from '../utils/helpers.js';

export async function getMe(req, res, next) {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', req.user.id)
      .single();

    if (error || !data) return notFound(res, 'User');

    return successResponse(res, data);
  } catch (err) {
    next(err);
  }
}

export async function updateMe(req, res, next) {
  try {
    const { display_name, bio, avatar_url, location } = req.body;

    const updates = {};
    if (display_name !== undefined) updates.display_name = display_name;
    if (bio !== undefined) updates.bio = bio;
    if (avatar_url !== undefined) updates.avatar_url = avatar_url;
    if (location !== undefined) updates.location = location;

    const { data, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', req.user.id)
      .select()
      .single();

    if (error) throw error;

    return successResponse(res, data);
  } catch (err) {
    next(err);
  }
}

export async function getUserByUsername(req, res, next) {
  try {
    const { username } = req.params;

    const { data: user, error } = await supabase
      .from('users')
      .select('id, username, display_name, avatar_url, bio, location, created_at')
      .eq('username', username)
      .single();

    if (error || !user) return notFound(res, 'User');

    const { count } = await supabase
      .from('medals')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id);

    return successResponse(res, { ...user, medal_count: count ?? 0 });
  } catch (err) {
    next(err);
  }
}
