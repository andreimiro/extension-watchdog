import { mountApp } from '../../src/ui/connected';

const root = document.getElementById('app');
if (root) void mountApp(root, 'dashboard');
