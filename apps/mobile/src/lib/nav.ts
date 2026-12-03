import { router } from 'expo-router';

/** Close a modal; fall back to home when it was opened directly (no history). */
export const closeScreen = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** Close every open modal and return to the tabs (used after saving through the multi-step add flow). */
export const closeAll = () => (router.canDismiss() ? router.dismissAll() : router.replace('/'));
