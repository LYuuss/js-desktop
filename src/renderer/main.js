import { createApp } from 'vue';

import {
    createApiClient
} from '@e12110037/js-npmpackage/api-client';

import {
    SharedApp
} from '@e12110037/js-npmpackage/vue';

import '@e12110037/js-npmpackage/vue.css';

const api = createApiClient('/api');

createApp(SharedApp, { api }).mount('#app');
