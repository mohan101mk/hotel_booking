export class AccountInputError extends Error {
    constructor(message) { super(message); this.status = 400; }
}

export const normalizeEmail = value => {
    if (typeof value !== 'string') throw new AccountInputError('Provide a valid email address.');
    const email = value.trim().toLowerCase();
    const parts = email.split('@');
    const local = parts[0], domain = parts[1];
    if (email.length > 254 || parts.length !== 2 || !local || local.length > 64 ||
        local.startsWith('.') || local.endsWith('.') || local.includes('..') ||
        !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local) ||
        !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(domain || '')) {
        throw new AccountInputError('Provide a valid email address.');
    }
    return email;
};

export const validatePassword = value => {
    if (typeof value !== 'string' || value.length < 6) throw new AccountInputError('Password must contain at least 6 characters.');
    if (Buffer.byteLength(value, 'utf8') > 72) throw new AccountInputError('Password is too long. Please shorten it.');
    return value;
};

export const validateUsername = value => {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > 100) {
        throw new AccountInputError('Provide a name between 1 and 100 characters.');
    }
    return value.trim();
};

// Legacy mixed-case/padded addresses remain usable, without selecting an arbitrary
// account if older data contains multiple addresses that normalize to the same value.
export const emailLookup = email => new RegExp(`^\\s*${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
