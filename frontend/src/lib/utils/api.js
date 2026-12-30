import { auth } from '../stores/auth.js';
import { getServerErrorMessage } from './i18n.js';

/**
 * Wrapper for API requests with automatic JWT handling.
 */
export async function apiRequest(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  // Add Bearer token if authenticated
  const token = auth.getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const response = await fetch(url, { ...options, headers });

    if (response.status === 204) return null;

    const data = await response.json();

    if (!response.ok) {
      if (response.status === 401) {
        // Token expired — logout and let UI handle re-auth
        auth.logout();
        throw new Error(getServerErrorMessage({ code: 'SESSION_EXPIRED' }));
      }
      const message = getServerErrorMessage(data, `Request failed (${response.status})`);
      throw Object.assign(new Error(message), {
        code: data.code,
        status: response.status,
      });
    }

    return data;
  } catch (error) {
    if (error.message.includes('Failed to fetch')) {
      throw new Error(getServerErrorMessage({ code: 'NETWORK' }));
    }
    throw error;
  }
}

export async function get(url) {
  return apiRequest(url, { method: 'GET' });
}

export async function post(url, body) {
  return apiRequest(url, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function put(url, body) {
  return apiRequest(url, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export async function patch(url, body) {
  return apiRequest(url, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function del(url) {
  return apiRequest(url, { method: 'DELETE' });
}

// ==================== Gift API ====================

/** All members; needs a session. */
export async function fetchUsers() {
  return get('/api/users');
}

export async function fetchUser(slug) {
  return get(`/api/users/${encodeURIComponent(slug)}`);
}

export async function fetchUserGifts(userSlug) {
  return get(`/api/users/${userSlug}/gifts`);
}

export async function createUserGift(userSlug, data) {
  return post(`/api/users/${userSlug}/gifts`, data);
}

export async function updateUserGift(userSlug, giftId, data) {
  return put(`/api/users/${userSlug}/gifts/${giftId}`, data);
}

export async function deleteUserGift(userSlug, giftId) {
  return del(`/api/users/${userSlug}/gifts/${giftId}`);
}

export async function reserveUserGift(userSlug, giftId, data) {
  return post(`/api/users/${userSlug}/gifts/${giftId}/reserve`, data);
}

export async function unreserveUserGift(userSlug, giftId, data) {
  return post(`/api/users/${userSlug}/gifts/${giftId}/unreserve`, data);
}

export async function purchaseUserGift(userSlug, giftId, data) {
  return post(`/api/users/${userSlug}/gifts/${giftId}/purchased`, data);
}

/** Link a reservation made with a secret code to the logged-in member. */
export async function claimUserGift(userSlug, giftId, data) {
  return post(`/api/users/${userSlug}/gifts/${giftId}/claim`, data);
}

/** Let other members join a gift that this member has reserved, or stop that. */
export async function setUserGiftJoint(userSlug, giftId, open) {
  return put(`/api/users/${userSlug}/gifts/${giftId}/joint`, { open });
}

export async function joinUserGift(userSlug, giftId) {
  return post(`/api/users/${userSlug}/gifts/${giftId}/join`, {});
}

export async function leaveUserGift(userSlug, giftId) {
  return post(`/api/users/${userSlug}/gifts/${giftId}/leave`, {});
}

/** Yearly dates of the logged-in member. */
export async function fetchHolidays() {
  return get('/api/my/holidays');
}

export async function createHoliday(data) {
  return post('/api/my/holidays', data);
}

export async function deleteHoliday(id) {
  return del(`/api/my/holidays/${id}`);
}

/** Gifts reserved by the logged-in member, each with the `owner` of the wishlist. */
export async function fetchReservations() {
  return get('/api/my/reservations');
}

/** Remove a gift that its owner has deleted from the member's reservations. */
export async function dismissReservation(giftId) {
  return del(`/api/my/reservations/${giftId}`);
}

export async function giftUserGift(userSlug, giftId) {
  return post(`/api/users/${userSlug}/gifts/${giftId}/gifted`, {});
}

// ==================== Reference Data API ====================

export async function fetchCategories(locale = 'ru') {
  return get(`/api/categories?locale=${locale}`);
}

export async function fetchPriorities(locale = 'ru') {
  return get(`/api/priorities?locale=${locale}`);
}

export async function createCategory(data) {
  return post('/api/categories', data);
}

export async function updateCategory(code, data) {
  return put(`/api/categories/${code}`, data);
}

export async function deleteCategory(code) {
  return del(`/api/categories/${code}`);
}

export async function createPriority(data) {
  return post('/api/priorities', data);
}

export async function updatePriority(code, data) {
  return put(`/api/priorities/${code}`, data);
}

export async function deletePriority(code) {
  return del(`/api/priorities/${code}`);
}

// ==================== Profile API ====================

export async function updateProfile(data) {
  return put('/api/auth/profile', data);
}

export async function changePassword(currentPassword, newPassword) {
  const result = await post('/api/auth/change-password', {
    current_password: currentPassword,
    new_password: newPassword,
  });
  // Every earlier session, this one included, is revoked: continue with the new token.
  auth.setToken(result.token);
}

export async function resetPassword(token, newPassword) {
  return post('/api/auth/reset-password', { token, new_password: newPassword });
}

// ==================== Invite & Admin API ====================

export async function fetchInvite(token) {
  return get(`/api/invites/${encodeURIComponent(token)}`);
}

export async function acceptInvite(token, data) {
  return post(`/api/invites/${encodeURIComponent(token)}/accept`, data);
}

export async function fetchMyInvites() {
  return get('/api/my/invites');
}

export async function createMyInvite(data) {
  return post('/api/my/invites', data);
}

export async function revokeMyInvite(id) {
  return post(`/api/my/invites/${id}/revoke`, {});
}

export async function fetchAdminInvites() {
  return get('/api/admin/invites');
}

export async function createAdminInvite(data) {
  return post('/api/admin/invites', data);
}

export async function revokeAdminInvite(id) {
  return post(`/api/admin/invites/${id}/revoke`, {});
}

export async function fetchAdminUsers() {
  return get('/api/admin/users');
}

export async function updateAdminUserAccess(id, data) {
  return patch(`/api/admin/users/${id}/access`, data);
}

export async function updateAdminUserEmail(id, email) {
  return patch(`/api/admin/users/${id}/email`, { email });
}

export async function createPasswordResetLink(id) {
  return post(`/api/admin/users/${id}/password-reset-link`, {});
}

// ==================== AI API ====================

/** Name, picture and price from the page of a product, without AI. */
export async function readProductPage(url) {
  return post('/api/extract-metadata', { url });
}

/** `skipPage`: the page of the link could not be read, do not try it again. */
export async function parseGift(text, locale = 'ru', { skipPage = false } = {}) {
  return post('/api/parse-gift', { text, locale, ...(skipPage && { skip_page: true }) });
}

export async function translateText(text, from, to) {
  return post('/api/translate', { text, from, to });
}
