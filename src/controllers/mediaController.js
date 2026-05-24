import { supabase } from '../utils/supabaseClient.js';
import { successResponse, notFound, forbidden } from '../utils/helpers.js';
import { v4 as uuidv4 } from 'uuid';

const MEDIA_BUCKET = 'achievement-media';

function getFileType(mimetype) {
  if (mimetype.startsWith('image/')) return 'photo';
  if (mimetype.startsWith('video/')) return 'video';
  return 'doc';
}

export async function uploadMedia(req, res, next) {
  try {
    const { achievement_id, caption } = req.body;

    if (!achievement_id) {
      return res.status(400).json({ error: true, message: 'achievement_id is required', status: 400 });
    }

    if (!req.file) {
      return res.status(400).json({ error: true, message: 'No file provided', status: 400 });
    }

    // Verify achievement belongs to user
    const { data: achievement, error: achError } = await supabase
      .from('achievements')
      .select('user_id')
      .eq('id', achievement_id)
      .single();

    if (achError || !achievement) return notFound(res, 'Achievement');
    if (achievement.user_id !== req.user.id) return forbidden(res);

    const ext = req.file.originalname.split('.').pop();
    const storagePath = `${req.user.id}/${achievement_id}/${uuidv4()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from(MEDIA_BUCKET)
      .upload(storagePath, req.file.buffer, {
        contentType: req.file.mimetype,
        upsert: false,
      });

    if (uploadError) throw uploadError;

    const { data: urlData } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(storagePath);

    const { data: mediaRecord, error: dbError } = await supabase
      .from('achievement_media')
      .insert({
        achievement_id,
        user_id: req.user.id,
        file_url: urlData.publicUrl,
        file_type: getFileType(req.file.mimetype),
        caption: caption ?? null,
      })
      .select()
      .single();

    if (dbError) throw dbError;

    return successResponse(res, mediaRecord, 201);
  } catch (err) {
    next(err);
  }
}

export async function deleteMedia(req, res, next) {
  try {
    const { id } = req.params;

    const { data: media, error: fetchError } = await supabase
      .from('achievement_media')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !media) return notFound(res, 'Media');
    if (media.user_id !== req.user.id) return forbidden(res);

    // Remove from storage
    const storagePath = media.file_url.split(`/${MEDIA_BUCKET}/`)[1];
    if (storagePath) {
      await supabase.storage.from(MEDIA_BUCKET).remove([storagePath]);
    }

    const { error } = await supabase.from('achievement_media').delete().eq('id', id);
    if (error) throw error;

    return successResponse(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}
