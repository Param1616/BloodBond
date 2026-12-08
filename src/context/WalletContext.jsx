import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createEVMClient, getInfuraRpcUrls } from '@metamask/connect-evm';
import { apiRequest, setAuth } from '../services/api';
import { useAuth } from './AuthContext';

const WalletContext = createContext(null);

const CHAIN_NAMES = {
    '0x1': 'Ethereum Mainnet',
    '0xaa36a7': 'Sepolia Testnet',
    '0x89': 'Polygon Mainnet',
    '0x13882': 'Polygon Amoy',
    '0xa4b1': 'Arbitrum One',
    '0xa': 'Optimism',
    '0x2105': 'Base'
};

export function formatShortAddress(address) {
    if (!address || address.length < 10) return address || '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function getNetworkLabel(chainId) {
    if (!chainId) return 'Unknown Network';
    const normalized = String(chainId).toLowerCase();
    return CHAIN_NAMES[normalized] || `Chain ${parseInt(normalized, 16) || normalized}`;
}

export function isSupportedNetwork(chainId) {
    if (!chainId) return true;
    return Boolean(CHAIN_NAMES[String(chainId).toLowerCase()]);
}

function mapWalletError(err) {
    const code = err?.code;
    const msg = String(err?.message || '');
    if (code === 4001 || /user rejected|user denied/i.test(msg)) {
        return 'Wallet connection request was rejected in MetaMask.';
    }
    if (code === -32002 || /already pending/i.test(msg)) {
        return 'A MetaMask connection request is already open. Please check your MetaMask extension.';
    }
    if (code === -32603 || /network|rpc|timeout|disconnected/i.test(msg)) {
        return 'Wallet network or RPC is unavailable. Please check your connection and try again.';
    }
    return msg || 'Failed to communicate with MetaMask.';
}

export function WalletProvider({ children }) {
    const { showToast, refreshMe } = useAuth();
    const [account, setAccount] = useState('');
    const [chainId, setChainId] = useState('');
    const [connecting, setConnecting] = useState(false);
    const [signing, setSigning] = useState(false);
    const [error, setError] = useState('');
    const [hasProvider, setHasProvider] = useState(false);
    const clientRef = useRef(null);
    const providerRef = useRef(null);

    const clearWalletState = useCallback(() => {
        setAccount('');
        setChainId('');
        localStorage.removeItem('bb_wallet_connected');
    }, []);

    // Initialize @metamask/connect-evm client + EIP-1193 listeners with cleanup
    useEffect(() => {
        let mounted = true;
        let activeProvider = null;

        const handleAccountsChanged = (accounts) => {
            if (!mounted) return;
            if (!accounts || accounts.length === 0) {
                clearWalletState();
                showToast('MetaMask wallet disconnected', 'info');
            } else {
                setAccount(accounts[0]);
                localStorage.setItem('bb_wallet_connected', '1');
            }
        };

        const handleChainChanged = (nextChainId) => {
            if (!mounted) return;
            setChainId(nextChainId || '');
            if (nextChainId && !isSupportedNetwork(nextChainId)) {
                setError(`Unsupported network (${getNetworkLabel(nextChainId)}). Consider switching to Ethereum Mainnet or Sepolia.`);
            } else {
                setError('');
            }
        };

        const handleDisconnect = () => {
            if (!mounted) return;
            clearWalletState();
        };

        async function initWallet() {
            const infuraKey = import.meta.env.VITE_INFURA_API_KEY || '';
            const supportedNetworks = infuraKey
                ? getInfuraRpcUrls({ infuraApiKey: infuraKey, chainIds: ['0x1', '0xaa36a7', '0x89'] })
                : { '0x1': 'https://cloudflare-eth.com', '0xaa36a7': 'https://rpc.sepolia.org' };

            try {
                const client = await createEVMClient({
                    dapp: {
                        name: 'BloodBond',
                        url: window.location.origin
                    },
                    api: { supportedNetworks },
                    ui: {
                        preferExtension: true,
                        showInstallModal: false
                    },
                    analytics: { enabled: false },
                    eventHandlers: {
                        accountsChanged: handleAccountsChanged,
                        chainChanged: handleChainChanged,
                        disconnect: handleDisconnect
                    }
                });
                if (!mounted) return;
                clientRef.current = client;
            } catch {
                // Fallback gracefully to direct window.ethereum EIP-1193 provider
            }

            const eth = typeof window !== 'undefined' ? window.ethereum : null;
            if (!eth) {
                setHasProvider(false);
                return;
            }
            setHasProvider(true);
            activeProvider = eth;
            providerRef.current = eth;

            if (eth.on) {
                eth.on('accountsChanged', handleAccountsChanged);
                eth.on('chainChanged', handleChainChanged);
                eth.on('disconnect', handleDisconnect);
            }

            // Restore authorized session after reload ONLY if MetaMask still authorizes it
            if (localStorage.getItem('bb_wallet_connected') === '1') {
                try {
                    const [accounts, currentChain] = await Promise.all([
                        eth.request({ method: 'eth_accounts' }),
                        eth.request({ method: 'eth_chainId' })
                    ]);
                    if (mounted && accounts && accounts[0]) {
                        setAccount(accounts[0]);
                        setChainId(currentChain || '');
                    } else if (mounted) {
                        clearWalletState();
                    }
                } catch {
                    if (mounted) clearWalletState();
                }
            }
        }

        initWallet();

        return () => {
            mounted = false;
            if (activeProvider && activeProvider.removeListener) {
                activeProvider.removeListener('accountsChanged', handleAccountsChanged);
                activeProvider.removeListener('chainChanged', handleChainChanged);
                activeProvider.removeListener('disconnect', handleDisconnect);
            }
        };
    }, [clearWalletState, showToast]);

    const connectWallet = useCallback(async () => {
        setError('');
        const eth = providerRef.current || (typeof window !== 'undefined' ? window.ethereum : null);
        if (!eth && !clientRef.current) {
            const msg = 'MetaMask extension is not detected in this browser. Install MetaMask to connect.';
            setError(msg);
            showToast(msg, 'error');
            return null;
        }

        if (account) {
            showToast(`Wallet already connected: ${formatShortAddress(account)}`, 'info');
            return account;
        }

        setConnecting(true);
        try {
            let accounts = [];
            let activeChain = '';

            if (eth) {
                accounts = await eth.request({ method: 'eth_requestAccounts' });
                activeChain = await eth.request({ method: 'eth_chainId' });
            } else if (clientRef.current) {
                const res = await clientRef.current.connect();
                accounts = res?.accounts || [];
                activeChain = res?.chainId || '';
            }

            if (!accounts || !accounts[0]) {
                throw new Error('No authorized MetaMask account returned.');
            }

            setAccount(accounts[0]);
            setChainId(activeChain || '');
            localStorage.setItem('bb_wallet_connected', '1');
            showToast(`Connected ${formatShortAddress(accounts[0])}`, 'success');
            return accounts[0];
        } catch (err) {
            const friendly = mapWalletError(err);
            setError(friendly);
            showToast(friendly, 'error');
            return null;
        } finally {
            setConnecting(false);
        }
    }, [account, showToast]);

    const disconnectWallet = useCallback(async () => {
        try {
            if (clientRef.current && clientRef.current.status === 'connected') {
                await clientRef.current.disconnect();
            }
        } catch {
            // ignore SDK disconnect errors
        }
        clearWalletState();
        setError('');
        showToast('Wallet disconnected', 'info');
    }, [clearWalletState, showToast]);

    const signInWithWallet = useCallback(async () => {
        setError('');
        const eth = providerRef.current || (typeof window !== 'undefined' ? window.ethereum : null);
        if (!eth) {
            const msg = 'MetaMask extension is required to sign authentication messages.';
            setError(msg);
            showToast(msg, 'error');
            return null;
        }

        const activeAccount = account || (await connectWallet());
        if (!activeAccount) return null;

        setSigning(true);
        try {
            const nonceData = await apiRequest('/auth/wallet/nonce', {
                method: 'POST',
                body: JSON.stringify({ wallet_address: activeAccount })
            });

            const signature = await eth.request({
                method: 'personal_sign',
                params: [nonceData.message, activeAccount]
            });

            const verified = await apiRequest('/auth/wallet/verify', {
                method: 'POST',
                body: JSON.stringify({
                    wallet_address: activeAccount,
                    message: nonceData.message,
                    signature
                })
            });

            if (verified.token && verified.user) {
                setAuth(verified.token, verified.user);
                await refreshMe();
            }
            showToast(verified.message || 'Wallet verified!', 'success');
            return verified;
        } catch (err) {
            const friendly = mapWalletError(err);
            setError(friendly);
            showToast(friendly, 'error');
            return null;
        } finally {
            setSigning(false);
        }
    }, [account, connectWallet, refreshMe, showToast]);

    return (
        <WalletContext.Provider value={{
            account,
            shortAddress: formatShortAddress(account),
            chainId,
            networkLabel: getNetworkLabel(chainId),
            isSupportedNetwork: isSupportedNetwork(chainId),
            connected: Boolean(account),
            hasProvider,
            connecting,
            signing,
            error,
            connectWallet,
            disconnectWallet,
            signInWithWallet
        }}>
            {children}
        </WalletContext.Provider>
    );
}

export function useWallet() {
    return useContext(WalletContext);
}
