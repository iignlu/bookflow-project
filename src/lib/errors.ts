// Supabase errors are not always Error instances, so read the message safely.
export const getErrorMessage = (error: unknown, fallback: string): string => {
    if (typeof error === 'object' && error !== null && 'message' in error) {
        const { message } = error;
        if (typeof message === 'string' && message) return message;
    }
    return fallback;
};
