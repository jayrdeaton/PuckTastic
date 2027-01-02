const { withAppCache } = require('@infinitetoken/metro-config/app-cache')
const { withIconFont } = require('@infinitetoken/metro-config/icon-font')
const { getDefaultConfig } = require('expo/metro-config')

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname)

// - withAppCache: Metro's cache keyed on this app's config, or the web build can be served another app's name and settings
// - withIconFont: on the web, the icon font cut down to the icons in use (npm run icon-font), since the full one is 573 KB ahead of
//   the first page
module.exports = withIconFont(withAppCache(config))
