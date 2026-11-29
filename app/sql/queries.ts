import authSql from './auth.sql?raw';
import catchesSql from './catches.sql?raw';
import demoSql from './demo.sql?raw';
import gearSql from './gear.sql?raw';
import photosSql from './photos.sql?raw';
import profilesSql from './profiles.sql?raw';
import spotsSql from './spots.sql?raw';
import { namedQueries } from './named-queries';

const auth = namedQueries(authSql);
const catches = namedQueries(catchesSql);
const demo = namedQueries(demoSql);
const gear = namedQueries(gearSql);
const photos = namedQueries(photosSql);
const profiles = namedQueries(profilesSql);
const spots = namedQueries(spotsSql);

export const consumeOauthTransactionSql = auth('consume-oauth-transaction');
export const createOauthTransactionSql = auth('create-oauth-transaction');
export const createSessionSql = auth('create-session');
export const deleteExpiredOauthTransactionsSql = auth(
  'delete-expired-oauth-transactions',
);
export const deleteExpiredOrReplacedSessionsSql = auth(
  'delete-expired-or-replaced-sessions',
);
export const deleteSessionSql = auth('delete-session');
export const findSessionUserSql = auth('find-session-user');

export const deleteCatchSql = catches('delete-catch');
export const deleteCatchFishSql = catches('delete-catch-fish');
export const deleteCatchLikesSql = catches('delete-catch-likes');
export const deleteCatchPhotosSql = catches('delete-catch-photos');
export const deleteCatchPositionSql = catches('delete-catch-position');
export const deleteUserCatchLikeSql = catches('delete-user-catch-like');
export const findCatchCoordinatesSql = catches('find-catch-coordinates');
export const findCatchFishIdSql = catches('find-catch-fish-id');
export const findCatchOwnerSql = catches('find-catch-owner');
export const findCatchPhotoKeySql = catches('find-catch-photo-key');
export const findFeaturedPhotoIdSql = catches('find-featured-photo-id');
export const findLocationVisibilitySql = catches('find-location-visibility');
export const findOwnedCatchIdSql = catches('find-owned-catch-id');
export const findPhotoForServingSql = catches('find-photo-for-serving');
export const getCatchLikeStatusSql = catches('get-catch-like-status');
export const insertCatchSql = catches('insert-catch');
export const insertCatchFishSql = catches('insert-catch-fish');
export const insertCatchLikeSql = catches('insert-catch-like');
export const insertCatchPhotoSql = catches('insert-catch-photo');
export const listAllCatchCombinationsSql = catches(
  'list-all-catch-combinations',
);
export const listAllCatchFishSql = catches('list-all-catch-fish');
export const listAllCatchPhotosSql = catches('list-all-catch-photos');
export const listCatchCombinationsSql = catches('list-catch-combinations');
export const listCatchPhotosSql = catches('list-catch-photos');
export const listCatchesWithLikesSql = catches('list-catches-with-likes');
export const listVisibleCatchPositionsSql = catches(
  'list-visible-catch-positions',
);
export const setUploadedFeaturedPhotoSql = catches(
  'set-uploaded-featured-photo',
);
export const updateCatchSql = catches('update-catch');
export const updateLocationVisibilitySql = catches(
  'update-location-visibility',
);
export const updatePhotoSpeciesSql = catches('update-photo-species');
export const upsertCatchPositionSql = catches('upsert-catch-position');

export const countDemoCatchesSql = demo('count-demo-catches');
export const createDemoCatchSql = demo('create-demo-catch');
export const createDemoFishSql = demo('create-demo-fish');
export const createDemoLikeSql = demo('create-demo-like');
export const createDemoProfileSql = demo('create-demo-profile');
export const deleteDemoCatchLikesSql = demo('delete-demo-catch-likes');
export const deleteDemoCatchesSql = demo('delete-demo-catches');
export const deleteUnusedDemoProfileSql = demo('delete-unused-demo-profile');
export const findDataMigrationSql = demo('find-data-migration');
export const listDemoCatchIdsSql = demo('list-demo-catch-ids');
export const recordDataMigrationSql = demo('record-data-migration');

export const combinationHistoryByGearSql = gear('combination-history-by-gear');
export const combinationHistoryBySetSql = gear('combination-history-by-set');
export const combinationHistoryBySignatureSql = gear(
  'combination-history-by-signature',
);
export const combinationHistoryBySpeciesSql = gear(
  'combination-history-by-species',
);
export const combinationValuesSql = gear('combination-values');
export const createGearSql = gear('create-gear');
export const createGearSetSql = gear('create-gear-set');
export const deleteCatchCombinationsSql = gear('delete-catch-combinations');
export const findOwnedGearIdsSql = gear('find-owned-gear-ids');
export const findOwnedSetIdSql = gear('find-owned-set-id');
export const insertCatchCombinationsSql = gear('insert-catch-combinations');
export const listOwnedGearSql = gear('list-owned-gear');
export const listOwnedGearIdsSql = gear('list-owned-gear-ids');
export const listOwnedGearSetsSql = gear('list-owned-gear-sets');
export const listOwnedSetIdsSql = gear('list-owned-set-ids');
export const searchCombinationHistorySql = gear('search-combination-history');
export const updateGearSql = gear('update-gear');
export const updateGearSetSql = gear('update-gear-set');

export const deleteDeletingObjectSql = photos('delete-deleting-object');
export const deletePhotoByKeySql = photos('delete-photo-by-key');
export const finishInventorySql = photos('finish-inventory');
export const hasUnseenInventoryObjectSql = photos(
  'has-unseen-inventory-object',
);
export const inventoryObjectValuesSql = photos('inventory-object-values');
export const listCatchObjectKeysSql = photos('list-catch-object-keys');
export const listPendingDeletionKeysSql = photos('list-pending-deletion-keys');
export const listUnseenInventoryKeysSql = photos('list-unseen-inventory-keys');
export const markCatchPhotosDeletingSql = photos('mark-catch-photos-deleting');
export const markObjectDeletingSql = photos('mark-object-deleting');
export const markUploadStoredSql = photos('mark-upload-stored');
export const readInventoryStatusSql = photos('read-inventory-status');
export const readOwnerUsedBytesSql = photos('read-owner-used-bytes');
export const readStorageSettingsSql = photos('read-storage-settings');
export const replaceDeletedFeaturedPhotoSql = photos(
  'replace-deleted-featured-photo',
);
export const reserveUploadSql = photos('reserve-upload');
export const updateInventoryCursorSql = photos('update-inventory-cursor');
export const updateInventoryObjectSql = photos('update-inventory-object');
export const updateStorageLimitsSql = photos('update-storage-limits');
export const upsertInventoryObjectsSql = photos('upsert-inventory-objects');

export const createProfileIfMissingSql = profiles('create-profile-if-missing');
export const findProfileSql = profiles('find-profile');
export const updateProfileSql = profiles('update-profile');

export const createSpotSql = spots('create-spot');
export const findMatchingSpotIdSql = spots('find-matching-spot-id');
export const findOwnedSpotIdSql = spots('find-owned-spot-id');
export const listOwnedSpotsSql = spots('list-owned-spots');
export const updateSpotSql = spots('update-spot');
