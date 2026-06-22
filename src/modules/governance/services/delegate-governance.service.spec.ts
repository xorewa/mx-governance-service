import { Vote } from '@multiversx/sdk-core/out';

process.env.NODE_CONFIG_DIR = 'src/config';
process.env.NODE_ENV = 'devnet';

const { delegateStakingProviders, gasConfig } = require('src/config');
const { DelegateGovernanceService } = require('./delegate-governance.service');

describe('DelegateGovernanceService', () => {
    const sender = 'erd1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq6gq4hu';
    const proposalId = 42;
    const provider = delegateStakingProviders.find(
        (item: any) => item.voteScAddress && item.voteScAddress === item.stakeScAddress,
    );

    beforeAll(() => {
        expect(provider).toBeDefined();
    });

    it('uses higher gas for the first delegated vote on a proposal', async () => {
        const { service, apiService, cacheService } = createService([]);

        const tx = await service.createDelegateVoteTransaction(
            sender,
            provider.voteScAddress,
            proposalId,
            Vote.YES,
        );

        expect(tx.gasLimit).toBe(BigInt(500_000_000));
        expect(apiService.get).toHaveBeenCalledWith(
            expect.stringContaining(`/transactions?receiver=${provider.voteScAddress}`),
        );
        expect(cacheService.set).not.toHaveBeenCalled();
    });

    it('keeps configured gas and caches when a prior vote exists', async () => {
        const { service, cacheService } = createService([
            {
                data: Buffer.from(`${provider.voteFunctionName}@${proposalId.toString(16)}@01`).toString('base64'),
            },
        ]);

        const tx = await service.createDelegateVoteTransaction(
            sender,
            provider.voteScAddress,
            proposalId,
            Vote.YES,
        );

        expect(tx.gasLimit).toBe(BigInt(gasConfig.governance.vote.onChainLegacyDelegation));
        expect(cacheService.set).toHaveBeenCalledWith(
            `governance:ftv:${provider.voteScAddress}:${proposalId}`,
            true,
            expect.any(Number),
        );
    });

    it('keeps configured gas and skips the API lookup when first-vote cache is warm', async () => {
        const { service, apiService } = createService([], true);

        const tx = await service.createDelegateVoteTransaction(
            sender,
            provider.voteScAddress,
            proposalId,
            Vote.YES,
        );

        expect(tx.gasLimit).toBe(BigInt(gasConfig.governance.vote.onChainLegacyDelegation));
        expect(apiService.get).not.toHaveBeenCalled();
    });

    function createService(votesOnContract: any[], cacheValue: boolean | null = null) {
        const apiConfigService = {
            getApiUrl: jest.fn().mockReturnValue('https://api.example.com'),
        };
        const tokenService = {};
        const providersMerkleTreeService = {};
        const apiService = {
            get: jest.fn().mockResolvedValue({ data: votesOnContract }),
        };
        const cacheService = {
            get: jest.fn().mockResolvedValue(cacheValue),
            set: jest.fn(),
        };

        const service = new DelegateGovernanceService(
            apiConfigService as any,
            tokenService as any,
            providersMerkleTreeService as any,
            apiService as any,
            cacheService as any,
        );

        return { service, apiService, cacheService };
    }
});
