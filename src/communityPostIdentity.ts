// Google Sheets may return a numerical cell as a number after refresh,
// while locally created review IDs are strings. Match exact serialized IDs,
// never display names, to preserve the existing ownership/like decisions.
type PostId = string | number | null | undefined;

export function sameCommunityPostId(left: PostId, right: PostId): boolean {
  return left != null && right != null && String(left) !== '' && String(left) === String(right);
}

export function hasCommunityPostId(ids: readonly (string | number)[], id: PostId): boolean {
  return ids.some(saved => sameCommunityPostId(saved, id));
}

export function withoutCommunityPostId(ids: readonly string[], id: PostId): string[] {
  return ids.filter(saved => !sameCommunityPostId(saved, id));
}
