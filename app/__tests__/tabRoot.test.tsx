import { Stack, Tabs, router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';

import { showTabRoot } from '@/lib/navigation/showTabRoot';

// A tab with a stack inside, wired like the app's Requests tab: tapping it must show the list, whatever the stack holds.
const withList: Record<string, unknown> = {
    '(tabs)/_layout': () => (
        <Tabs>
            <Tabs.Screen name="dashboard/index" options={{ title: 'dash' }} />
            <Tabs.Screen
                name="assist"
                listeners={({ navigation }: any) => ({
                    tabPress: (e: any) => {
                        e.preventDefault();
                        showTabRoot(navigation, e, 'assist');
                    },
                })}
            />
        </Tabs>
    ),
    '(tabs)/dashboard/index': () => <Text>DASHBOARD</Text>,
    '(tabs)/assist/_layout': { unstable_settings: { anchor: 'index' }, default: () => <Stack screenOptions={{ headerShown: false }} /> },
    '(tabs)/assist/index': () => <Text>REQUESTS LIST</Text>,
    '(tabs)/assist/scheduled-request': () => <Text>SCHEDULED REQUEST</Text>,
};
// The same, but with no anchor: a screen entered by a link (a card on another tab, a notification) is alone in the stack.
const withoutList = { ...withList, '(tabs)/assist/_layout': () => <Stack screenOptions={{ headerShown: false }} /> };

const where = () => (screen.queryByText('DASHBOARD') ? 'DASHBOARD' : screen.queryByText('REQUESTS LIST') ? 'LIST' : screen.queryByText('SCHEDULED REQUEST') ? 'REQUEST' : '?');
const tapRequestsTab = async () => {
    const tab = screen.getAllByRole('button').find((b: any) => /assist/i.test(String(b.props.accessibilityLabel ?? '')));
    await act(async () => { fireEvent.press(tab as never); });
};
const openRequest = () => act(async () => { router.push({ pathname: '/assist/scheduled-request' as never, params: { requestId: String(Math.random()) } }); });

describe('tapping a tab with screens stacked inside it', () => {
    const cases: [string, Record<string, unknown>, string, number][] = [
        ['a request over the list', withList, '/assist', 1],
        ['two requests over the list', withList, '/assist', 2],
        ['a request alone in the stack', withoutList, '/assist/scheduled-request', 0],
        ['two requests alone in the stack', withoutList, '/assist/scheduled-request', 1],
    ];
    it.each(cases)('%s: shows the list, and back leaves the tab instead of reopening a request', async (_name, tree, url, pushes) => {
        renderRouter(tree as never, { initialUrl: url });
        for (let i = 0; i < pushes; i += 1) await openRequest();
        await tapRequestsTab();
        expect(where()).toBe('LIST');
        await act(async () => { router.back(); });
        expect(where()).toBe('DASHBOARD');
    });

    it('from another tab', async () => {
        renderRouter(withoutList as never, { initialUrl: '/assist/scheduled-request' });
        await act(async () => { router.navigate('/dashboard' as never); });
        expect(where()).toBe('DASHBOARD');
        await tapRequestsTab();
        expect(where()).toBe('LIST');
    });
});
