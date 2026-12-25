/**
 * @license Copyright (c) 2003-2023, CKSource Holding sp. z o.o. All rights reserved.
 * For licensing, see LICENSE.md or https://ckeditor.com/legal/ckeditor-oss-license
 */

'use strict';

const path = require('path');
const webpack = require('webpack');
const { styles } = require('@ckeditor/ckeditor5-dev-utils');
const TerserPlugin = require('terser-webpack-plugin');

module.exports = {
    performance: { hints: false },

    entry: {
        ckeditor: {
            import: path.resolve(__dirname, 'src', 'ckeditor.js'),
            library: { name: 'ClassicEditor', type: 'umd', export: 'default' }
        },
        formulas: {
            import: path.resolve(__dirname, 'src', 'formulas.js'),
            library: { name: 'C54Formulas', type: 'umd' }
        }
    },

    output: {
        path: path.resolve(__dirname, 'build'),
        filename: '[name].js'
    },

    // Force all CKEditor packages to resolve from the same location
    resolve: {
        alias: {
            '@ckeditor/ckeditor5-core': path.resolve(__dirname, 'node_modules/@ckeditor/ckeditor5-core'),
            '@ckeditor/ckeditor5-engine': path.resolve(__dirname, 'node_modules/@ckeditor/ckeditor5-engine'),
            '@ckeditor/ckeditor5-utils': path.resolve(__dirname, 'node_modules/@ckeditor/ckeditor5-utils'),
            '@ckeditor/ckeditor5-ui': path.resolve(__dirname, 'node_modules/@ckeditor/ckeditor5-ui'),
            '@ckeditor/ckeditor5-widget': path.resolve(__dirname, 'node_modules/@ckeditor/ckeditor5-widget'),
            '@ckeditor/ckeditor5-watchdog': path.resolve(__dirname, 'node_modules/@ckeditor/ckeditor5-watchdog'),
            '@ckeditor/ckeditor5-clipboard': path.resolve(__dirname, 'node_modules/@ckeditor/ckeditor5-clipboard'),
            '@ckeditor/ckeditor5-enter': path.resolve(__dirname, 'node_modules/@ckeditor/ckeditor5-enter'),
            '@ckeditor/ckeditor5-typing': path.resolve(__dirname, 'node_modules/@ckeditor/ckeditor5-typing'),
            '@ckeditor/ckeditor5-undo': path.resolve(__dirname, 'node_modules/@ckeditor/ckeditor5-undo'),
            '@ckeditor/ckeditor5-upload': path.resolve(__dirname, 'node_modules/@ckeditor/ckeditor5-upload'),
        }
    },

    optimization: {
        minimizer: [
            new TerserPlugin({
                sourceMap: true,
                terserOptions: {
                    output: {
                        comments: /^!/
                    }
                },
                extractComments: false
            })
        ]
    },

    plugins: [
        new webpack.DefinePlugin({
            'CKEDITOR_VERSION': JSON.stringify('38.1.0')
        })
    ],

    module: {
        rules: [
            {
                // CKEditor 38 imports its own modules without file extensions; this package is "type": "module"
                test: /\.m?js$/,
                resolve: { fullySpecified: false }
            },
            {
                test: /[\\/]mathlive(\.min)?\.mjs$/,
                loader: path.resolve(__dirname, 'tools', 'centre-arrays-loader.cjs')
            },
            {
                test: /\.svg$/,
                use: ['raw-loader']
            },
            {
                // MathLive's maths fonts go inside the build, so the admin needs no extra files or font server.
                test: /\.woff2$/,
                type: 'asset/inline'
            },
            {
                test: /\.css$/,
                use: [
                    {
                        loader: 'style-loader',
                        options: {
                            injectType: 'singletonStyleTag',
                            attributes: {
                                'data-cke': true
                            }
                        }
                    },
                    {
                        loader: 'css-loader'
                    },
                    {
                        loader: 'postcss-loader',
                        options: {
                            postcssOptions: styles.getPostCssConfig({
                                themeImporter: {
                                    themePath: require.resolve('@ckeditor/ckeditor5-theme-lark')
                                },
                                minify: true
                            })
                        }
                    }
                ]
            }
        ]
    }
};
