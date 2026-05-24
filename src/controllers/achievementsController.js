import { supabase } from '../utils/supabaseClient.js';
import { generateMedal } from '../utils/medalGenerator.js';
import { successResponse, listResponse, notFound, forbidden } from '../utils/helpers.js';

export async function listAchievements(req, res, next) {
  try {
    const { status } = req.query;

    let query = supabase
      .from('achievements')
      .select('*')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });

    if (status === 'active' || status === 'completed') {
      query = query.eq('status', status);
    }

    const { data, error } = await query;
    if (error) throw error;

    return listResponse(res, data);
  } catch (err) {
    next(err);
  }
}

export async function createAchievement(req, res, next) {
  try {
    const { title, description, category, target_date } = req.body;

    if (!title || !category) {
      return res.status(400).json({ error: true, message: 'title and category are required', status: 400 });
    }

    const validCategories = ['fitness', 'learning', 'personal', 'custom'];
    if (!validCategories.includes(category)) {
      return res.status(400).json({
        error: true,
        message: `category must be one of: ${validCategories.join(', ')}`,
        status: 400,
      });
    }

    const { data, error } = await supabase
      .from('achievements')
      .insert({
        user_id: req.user.id,
        title,
        description,
        category,
        target_date: target_date ?? null,
      })
      .select()
      .single();

    if (error) throw error;

    return successResponse(res, data, 201);
  } catch (err) {
    next(err);
  }
}

export async function getAchievement(req, res, next) {
  try {
    const { id } = req.params;

    const { data: achievement, error } = await supabase
      .from('achievements')
      .select('*')
      .eq('id', id)
      .eq('user_id', req.user.id)
      .single();

    if (error || !achievement) return notFound(res, 'Achievement');

    const { data: media } = await supabase
      .from('achievement_media')
      .select('*')
      .eq('achievement_id', id)
      .order('uploaded_at', { ascending: false });

    return successResponse(res, { ...achievement, media: media ?? [] });
  } catch (err) {
    next(err);
  }
}

export async function updateAchievement(req, res, next) {
  try {
    const { id } = req.params;

    const { data: existing, error: fetchError } = await supabase
      .from('achievements')
      .select('user_id')
      .eq('id', id)
      .single();

    if (fetchError || !existing) return notFound(res, 'Achievement');
    if (existing.user_id !== req.user.id) return forbidden(res);

    const { title, description, category, target_date } = req.body;
    const updates = {};
    if (title !== undefined) updates.title = title;
    if (description !== undefined) updates.description = description;
    if (category !== undefined) updates.category = category;
    if (target_date !== undefined) updates.target_date = target_date;

    const { data, error } = await supabase
      .from('achievements')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    return successResponse(res, data);
  } catch (err) {
    next(err);
  }
}

export async function deleteAchievement(req, res, next) {
  try {
    const { id } = req.params;

    const { data: existing, error: fetchError } = await supabase
      .from('achievements')
      .select('user_id')
      .eq('id', id)
      .single();

    if (fetchError || !existing) return notFound(res, 'Achievement');
    if (existing.user_id !== req.user.id) return forbidden(res);

    // Delete associated media files from storage
    const { data: mediaItems } = await supabase
      .from('achievement_media')
      .select('file_url')
      .eq('achievement_id', id);

    if (mediaItems?.length) {
      const paths = mediaItems
        .map((m) => m.file_url.split('/achievement-media/')[1])
        .filter(Boolean);

      if (paths.length) {
        await supabase.storage.from('achievement-media').remove(paths);
      }
    }

    const { error } = await supabase.from('achievements').delete().eq('id', id);
    if (error) throw error;

    return successResponse(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}

export async function completeAchievement(req, res, next) {
  try {
    const { id } = req.params;

    const { data: achievement, error: fetchError } = await supabase
      .from('achievements')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !achievement) return notFound(res, 'Achievement');
    if (achievement.user_id !== req.user.id) return forbidden(res);

    if (achievement.status === 'completed') {
      return res.status(409).json({ error: true, message: 'Achievement is already completed', status: 409 });
    }

    const { data: userProfile } = await supabase
      .from('users')
      .select('id, username, display_name')
      .eq('id', req.user.id)
      .single();

    const completedAt = new Date().toISOString();

    // Use the most recent photo uploaded to this achievement as the medal face image
    let faceImageBuffer = null;
    const { data: latestPhoto } = await supabase
      .from('achievement_media')
      .select('file_url')
      .eq('achievement_id', id)
      .eq('file_type', 'photo')
      .order('uploaded_at', { ascending: false })
      .limit(1)
      .single();

    if (latestPhoto?.file_url) {
      try {
        const resp = await fetch(latestPhoto.file_url);
        if (resp.ok) {
          const arrayBuf = await resp.arrayBuffer();
          faceImageBuffer = Buffer.from(arrayBuf);
        }
      } catch (_) {
        // Silently fall back to category icon if image fetch fails
      }
    }

    const { medal_image_url, metadata } = await generateMedal(
      achievement,
      userProfile ?? { id: req.user.id },
      faceImageBuffer,
    );

    // Mark achievement complete
    await supabase
      .from('achievements')
      .update({ status: 'completed', completed_at: completedAt })
      .eq('id', id);

    // Insert medal record
    const { data: medal, error: medalError } = await supabase
      .from('medals')
      .insert({
        achievement_id: id,
        user_id: req.user.id,
        title: achievement.title,
        description: achievement.description,
        medal_image_url,
        metadata,
        is_sponsored: false,
      })
      .select()
      .single();

    if (medalError) throw medalError;

    return successResponse(res, medal, 201);
  } catch (err) {
    next(err);
  }
}

export async function addStravaLink(req, res, next) {
  try {
    const { id } = req.params;
    const { strava_url } = req.body;

    if (!strava_url) {
      return res.status(400).json({ error: true, message: 'strava_url is required', status: 400 });
    }

    const { data: existing, error: fetchError } = await supabase
      .from('achievements')
      .select('user_id, metadata')
      .eq('id', id)
      .single();

    if (fetchError || !existing) return notFound(res, 'Achievement');
    if (existing.user_id !== req.user.id) return forbidden(res);

    const updatedMetadata = { ...(existing.metadata ?? {}), strava_url };

    const { data, error } = await supabase
      .from('achievements')
      .update({ metadata: updatedMetadata })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    return successResponse(res, data);
  } catch (err) {
    next(err);
  }
}
