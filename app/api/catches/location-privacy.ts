import { ApiError } from '../access';
import { getDb } from './db';
import type { Position } from '../../fishing-position';
import {
  approximateArea,
  parseVisibility,
  type LocationVisibility,
} from '../../location-privacy';
import findCatchCoordinatesSql from '../../sql/catches/find-catch-coordinates.sql?raw';
import findLocationVisibilitySql from '../../sql/catches/find-location-visibility.sql?raw';
import updateLocationVisibilitySql from '../../sql/catches/update-location-visibility.sql?raw';

export function visibilityInput(
  body: Record<string, unknown>,
  fallback: LocationVisibility = 'area',
) {
  if (!Object.hasOwn(body, 'locationVisibility')) return fallback;
  const visibility = parseVisibility(body.locationVisibility);
  if (!visibility)
    throw new ApiError(400, '場所の公開範囲を確認してください。');
  return visibility;
}

export async function visibilityStatement(
  id: number,
  body: Record<string, unknown>,
  position: Position | null | undefined,
) {
  // Older clients preserve both the visibility and the unpublished legacy snapshot.
  if (position === undefined && !Object.hasOwn(body, 'locationVisibility'))
    return null;
  const db = getDb(),
    current = await db
      .prepare(findLocationVisibilitySql)
      .bind(id)
      .first<{ location_visibility: LocationVisibility }>();
  const visibility = visibilityInput(body, current?.location_visibility);
  const saved =
    position === undefined
      ? await db.prepare(findCatchCoordinatesSql).bind(id).first<Position>()
      : position;
  const area = visibility === 'area' && saved ? approximateArea(saved) : null;
  return db
    .prepare(updateLocationVisibilitySql)
    .bind(visibility, area?.latitude ?? null, area?.longitude ?? null, id);
}
