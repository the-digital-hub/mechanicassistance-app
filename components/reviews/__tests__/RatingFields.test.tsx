import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { LayoutAnimation } from 'react-native';

import { RatingFields } from '../RatingFields';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));

const base = {
    rating: 0, onRating: jest.fn(), tags: [] as string[], onTags: jest.fn(),
    options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }],
    tagsTitle: 'What stood out?', comment: '', onComment: jest.fn(), commentPlaceholder: 'Comment',
};

describe('RatingFields', () => {
    beforeEach(() => jest.clearAllMocks());

    it('picks the stars, adds and removes options, and types the comment', () => {
        const tree = render(<RatingFields {...base} tags={['a']} />);
        fireEvent.press(tree.getByTestId('rating-star-4'));
        expect(base.onRating).toHaveBeenCalledWith(4);
        fireEvent.press(tree.getByTestId('rating-tag-b'));
        expect(base.onTags).toHaveBeenCalledWith(['a', 'b']);
        fireEvent.press(tree.getByTestId('rating-tag-a'));
        expect(base.onTags).toHaveBeenLastCalledWith([]);
        fireEvent.changeText(tree.getByPlaceholderText('Comment'), 'Great');
        expect(base.onComment).toHaveBeenCalledWith('Great');
    });

    it('animates the reveal of the options and the comment on the first star, and only then', () => {
        const spy = jest.spyOn(LayoutAnimation, 'configureNext').mockImplementation(() => undefined);
        const first = render(<RatingFields {...base} revealAfterRating />);
        fireEvent.press(first.getByTestId('rating-star-3'));
        expect(spy).toHaveBeenCalledTimes(1);
        expect(base.onRating).toHaveBeenCalledWith(3);
        // Already rated: changing the stars moves nothing.
        const rated = render(<RatingFields {...base} rating={3} revealAfterRating />);
        fireEvent.press(rated.getByTestId('rating-star-5'));
        expect(spy).toHaveBeenCalledTimes(1);
        // Not a form that waits for the stars: nothing to reveal.
        const plain = render(<RatingFields {...base} />);
        fireEvent.press(plain.getByTestId('rating-star-2'));
        expect(spy).toHaveBeenCalledTimes(1);
        spy.mockRestore();
    });
});
