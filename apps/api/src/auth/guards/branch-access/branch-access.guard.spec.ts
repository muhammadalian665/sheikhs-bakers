import { BranchAccessGuard } from './branch-access.guard.js';

describe('BranchAccessGuard', () => {
  it('should be defined', () => {
    expect(new BranchAccessGuard()).toBeDefined();
  });
});
