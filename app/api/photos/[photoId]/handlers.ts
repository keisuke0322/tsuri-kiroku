import { authenticate, json, apiError, privateHeaders } from '../../access';
import { getDb } from '../../catches/db';
import { getBucket, validId } from '../../catches/photos';
import findPhotoForServingSql from '../../../sql/catches/find-photo-for-serving.sql?raw';

export async function GET(
  req: Request,
  ctx: { params: Promise<{ photoId: string }> },
) {
  try {
    await authenticate(req);
    const id = validId((await ctx.params).photoId);
    if (!id) return json({ error: '写真が見つかりません。' }, 404);
    try {
      const photo = await getDb()
        .prepare(findPhotoForServingSql)
        .bind(id)
        .first<{ object_key: string; content_type: string }>();
      if (!photo) return json({ error: '写真が見つかりません。' }, 404);
      const object = await getBucket().get(photo.object_key);
      if (!object) return json({ error: '写真が見つかりません。' }, 404);
      return new Response(object.body, {
        headers: {
          'Content-Type': photo.content_type,
          ...privateHeaders,
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox",
        },
      });
    } catch (e) {
      return apiError(e);
    }
  } catch (e) {
    return apiError(e);
  }
}
