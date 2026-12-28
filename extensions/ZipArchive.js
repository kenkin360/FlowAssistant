var ZipArchive=Function.extend(Object, function () {
	var _=this(ZipArchive);
	ZipArchive=_[ZipArchive];

	function ZipArchive() {
		_['base'].apply(this, arguments);
		_(this).m_entries=[];
	}

	_['private'].Crc32=function (bytes) {
		let crc=0xffffffff;
		for (let i=0; i<bytes.length; i++) {
			crc^=bytes[i];
			for (let j=0; j<8; j++) {
				crc=(crc>>>1)^(crc&1?0xedb88320:0);
			}
		}
		return (crc^0xffffffff)>>>0;
	};

	_['private'].ToBytes=function (content) {
		if ('string'===typeof content) {
			return (new TextEncoder()).encode(content);
		}
		if (content instanceof Uint8Array) {
			return content;
		}
		if (content instanceof ArrayBuffer) {
			return new Uint8Array(content);
		}
		if (ArrayBuffer.isView(content)) {
			return new Uint8Array(content.buffer, content.byteOffset, content.byteLength);
		}
		return new Uint8Array(content??[]);
	};

	_['private'].BytesToBase64=function (bytes) {
		let chunkSize=0x4000;
		let binary='';
		for (let i=0; i<bytes.length; i+=chunkSize) {
			let chunk=bytes.subarray(i, i+chunkSize);
			binary+=String.fromCharCode.apply(null, chunk);
		}
		return btoa(binary);
	};

	_['public'].Add=function (name, content) {
		if (('string'!==typeof name)||(0===name.length)) {
			throw new Error('Archive entry name must be a non-empty string.');
		}
		(_(this).m_entries).push({
			name: name
			, data: _(this).ToBytes(content)
		});
		return this;
	};

	_['public'].Clear=function () {
		_(this).m_entries=[];
		return this;
	};

	_['public'].Build=function (files) {
		let $this=_(this);
		let entries=[];
		if (Array.isArray(files)) {
			for (let i=0; i<files.length; i++) {
				let file=files[i];
				entries.push({
					name: String(file?.name??'')
					, data: $this.ToBytes(file?.content)
				});
			}
		}
		else {
			entries=$this.m_entries;
		}
		let encoder=new TextEncoder();
		let localParts=[];
		let centralParts=[];
		let offset=0;
		for (let i=0; i<entries.length; i++) {
			let entry=entries[i];
			if (0===entry.name.length) {
				throw new Error('Archive entry name must be a non-empty string.');
			}
			let nameBytes=encoder.encode(entry.name);
			let dataBytes=entry.data;
			let crc=$this.Crc32(dataBytes);
			let localHeader=new ArrayBuffer(30+nameBytes.length);
			let lv=new DataView(localHeader);
			lv.setUint32(0, 0x04034b50, true);
			lv.setUint16(4, 20, true);
			lv.setUint16(6, 0x0800, true);
			lv.setUint16(8, 0, true);
			lv.setUint16(10, 0, true);
			lv.setUint16(12, 0x5421, true);
			lv.setUint32(14, crc, true);
			lv.setUint32(18, dataBytes.length, true);
			lv.setUint32(22, dataBytes.length, true);
			lv.setUint16(26, nameBytes.length, true);
			lv.setUint16(28, 0, true);
			(new Uint8Array(localHeader, 30)).set(nameBytes);
			localParts.push(new Uint8Array(localHeader), dataBytes);
			let centralHeader=new ArrayBuffer(46+nameBytes.length);
			let cv=new DataView(centralHeader);
			cv.setUint32(0, 0x02014b50, true);
			cv.setUint16(4, 20, true);
			cv.setUint16(6, 20, true);
			cv.setUint16(8, 0x0800, true);
			cv.setUint16(10, 0, true);
			cv.setUint16(12, 0, true);
			cv.setUint16(14, 0x5421, true);
			cv.setUint32(16, crc, true);
			cv.setUint32(20, dataBytes.length, true);
			cv.setUint32(24, dataBytes.length, true);
			cv.setUint16(28, nameBytes.length, true);
			cv.setUint16(30, 0, true);
			cv.setUint16(32, 0, true);
			cv.setUint16(34, 0, true);
			cv.setUint16(36, 0, true);
			cv.setUint32(38, 0, true);
			cv.setUint32(42, offset, true);
			(new Uint8Array(centralHeader, 46)).set(nameBytes);
			centralParts.push(new Uint8Array(centralHeader));
			offset+=30+nameBytes.length+dataBytes.length;
		}
		let centralSize=0;
		for (let i=0; i<centralParts.length; i++) {
			centralSize+=centralParts[i].length;
		}
		let eocd=new ArrayBuffer(22);
		let ev=new DataView(eocd);
		ev.setUint32(0, 0x06054b50, true);
		ev.setUint16(4, 0, true);
		ev.setUint16(6, 0, true);
		ev.setUint16(8, entries.length, true);
		ev.setUint16(10, entries.length, true);
		ev.setUint32(12, centralSize, true);
		ev.setUint32(16, offset, true);
		ev.setUint16(20, 0, true);
		let allParts=localParts.concat(centralParts, [new Uint8Array(eocd)]);
		let totalLength=0;
		for (let i=0; i<allParts.length; i++) {
			totalLength+=allParts[i].length;
		}
		let result=new Uint8Array(totalLength);
		let pos=0;
		for (let i=0; i<allParts.length; i++) {
			result.set(allParts[i], pos);
			pos+=allParts[i].length;
		}
		return result;
	};

	_['public'].ToBase64=function (files) {
		return _(this).BytesToBase64(this.Build(files));
	};

	_['public'].DownloadAsync=async function (args) {
		let options=args??{};
		let files=options.files;
		let filename=options.filename??'archive.txt';
		let mimeType=options.mimeType??'text/plain';
		let base64=this.ToBase64(files);
		if (('undefined'===typeof Flow)||(null===Flow)) {
			throw new Error('Flow SDK is unavailable.');
		}
		return await Flow.download({
			base64: base64
			, mimeType: mimeType
			, filename: filename
		});
	};

	_['private'].m_entries=null;

	ZipArchive.Default=new ZipArchive();
	ZipArchive.Build=((ZipArchive.Default).Build).bind(ZipArchive.Default);
	ZipArchive.ToBase64=((ZipArchive.Default).ToBase64).bind(ZipArchive.Default);
	ZipArchive.DownloadAsync=((ZipArchive.Default).DownloadAsync).bind(ZipArchive.Default);
	(ZipArchive.DownloadAsync).Description='Pack files into a ZIP archive and download via Flow.download using an allowlisted filename/mimeType. Arguments: {files: [{name, content}], filename, mimeType}.';
});
