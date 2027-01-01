export interface RedirectableUser {
    role?: string | null;
    phone?: string | null;
    email?: string | null;
    phone_verified?: boolean | null;
    email_verified?: boolean | null;
}

const AUTH_LOOP_PREFIXES = [
    '/login',
    '/register',
    '/social-callback',
    '/complete-profile',
    '/verify',
    '/verify-email',
    '/forgot-password',
];

/**
 * Accepts only same-origin relative paths (prevents open redirects and auth loops).
 */
export function sanitizeNextPath(next?: string | null): string | null {
    if (!next) return null;
    const trimmed = next.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
        return null;
    }
    if (/^\/[a-zA-Z]+:/.test(trimmed)) {
        return null;
    }
    const basePath = trimmed.split('?')[0].split('#')[0];
    if (AUTH_LOOP_PREFIXES.some((prefix) => basePath === prefix || basePath.startsWith(`${prefix}/`))) {
        return null;
    }
    return trimmed;
}

export function appendNextParam(route: string, next?: string | null): string {
    const safeNext = sanitizeNextPath(next);
    if (!safeNext) return route;
    const sep = route.includes('?') ? '&' : '?';
    return `${route}${sep}next=${encodeURIComponent(safeNext)}`;
}

export function getRoleDashboardRoute(role?: string | null): string {
    switch (role) {
        case 'admin':
            return '/admin/dashboard';
        case 'trader':
            return '/trader/dashboard';
        case 'delivery':
            return '/delivery/dashboard';
        case 'resident':
            return '/resident/dashboard';
        default:
            return '/';
    }
}

export function getPostAuthRoute(
    user: RedirectableUser,
    options: { requiresCompletion?: boolean; next?: string | null; fromSocial?: boolean } = {}
): string {
    const safeNext = sanitizeNextPath(options.next);

    if (options.requiresCompletion || !user.phone || !user.role) {
        return appendNextParam('/complete-profile', safeNext);
    }

    const isVerified = Boolean(user.phone_verified || user.email_verified);
    if (!isVerified && !options.fromSocial) {
        const verifyRoute = user.email && !user.phone ? '/verify-email' : '/verify';
        return appendNextParam(verifyRoute, safeNext);
    }

    if (options.fromSocial && !user.phone_verified) {
        return appendNextParam('/verify', safeNext);
    }

    if (safeNext) {
        return safeNext;
    }

    return getRoleDashboardRoute(user.role);
}
