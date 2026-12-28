import { router } from 'expo-router';
import { StackActions } from 'expo-router/react-navigation';

type TabNavigation = {
    getState: () => { routes: { key: string; state?: { key?: string; routes?: { name: string }[] } }[] };
    dispatch: (action: object) => void;
    navigate: (...args: never[]) => void;
};

/**
 * What tapping a tab does when it already has screens stacked inside it (a detail opened from the list): the stack goes back to its first
 * screen, and that screen has to be the list. In React Navigation 8 `navigate` no longer pops a stack to a screen that is already in it, and a
 * `RESET` with a partial state ({ index, routes }) is ignored with a warning, so a stack that was entered straight on a detail (a card on
 * another tab, a notification) and has no list under it could not be emptied this way: the tab kept showing the detail. The detail is swapped
 * for the list with the router instead.
 *
 * `tab` is the tab's name, which is also its path (`assist` → `/assist`).
 */
export function showTabRoot(navigation: TabNavigation, event: { target?: string }, tab: string) {
    const nested = navigation.getState().routes.find((r) => r.key === event.target)?.state;
    if (nested?.key) {
        navigation.dispatch({ ...StackActions.popToTop(), target: nested.key });
        // What is left is the stack's first screen: when it is not the list, the list takes its place.
        if (nested.routes?.[0] && nested.routes[0].name !== 'index') router.replace(`/${tab}` as never);
    }
    (navigation.navigate as unknown as (name: string, params: object) => void)(tab, { screen: 'index' });
}
