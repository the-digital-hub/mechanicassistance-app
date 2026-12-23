import { render } from '@testing-library/react-native';
import React from 'react';

import { SkeletonCards } from '../SkeletonCards';

describe('SkeletonCards', () => {
    it('draws as many placeholder cards as asked', () => {
        const { getByTestId } = render(<SkeletonCards count={2} />);
        expect(getByTestId('skeleton-cards').children).toHaveLength(2);
    });
});
