import { configure } from '@testing-library/react';
import '@testing-library/jest-dom';

// The default 1s is too short when several test files share the CPU
configure({ asyncUtilTimeout: 4000 });
