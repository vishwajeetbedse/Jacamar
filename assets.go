// SPDX-FileCopyrightText: 2025 The Jacamar Contributors
// SPDX-License-Identifier: AGPL-3.0-only

package jacamar

import "embed"

// WebFS embeds the standalone Phase 1 Bento/Creme web interface.
//
//go:embed web/index.html
var WebFS embed.FS
