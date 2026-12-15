export const clearStoredSession = storage => {
    storage.removeItem('token');
    storage.removeItem('user');
};

export const validatedUser = user => {
    if (!user || typeof user.id !== 'string' || !user.id ||
        !['user', 'hotelOwner'].includes(user.role) || typeof user.username !== 'string' || typeof user.email !== 'string') {
        throw new Error('Invalid session response.');
    }
    return { id: user.id, username: user.username, email: user.email, image: user.image || '', role: user.role };
};

export const readVerifiedSession = async ({ api, storage, url, signal }) => {
    const token = storage.getItem('token');
    if (!token) {
        storage.removeItem('user');
        return { user: null, token: null };
    }
    try {
        const response = await api.get(url, { headers: { token }, signal, timeout: 10000 });
        if (signal?.aborted || storage.getItem('token') !== token) return { stale: true };
        if (!response.data.success) throw new Error('Unable to verify your session.');
        const user = validatedUser(response.data.user);
        storage.setItem('user', JSON.stringify(user));
        return { user, token };
    } catch (error) {
        if (signal?.aborted || storage.getItem('token') !== token) return { stale: true };
        if (error.response?.status === 401) {
            clearStoredSession(storage);
            return { user: null, token: null };
        }
        throw error;
    }
};

// Only used to expire a session already verified by the server; roles come from MongoDB.
export const tokenExpiresAt = token => {
    try {
        const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const claims = JSON.parse(atob(encoded));
        return Number.isFinite(claims.exp) && claims.exp > 0 ? claims.exp * 1000 : null;
    } catch {
        return null;
    }
};
