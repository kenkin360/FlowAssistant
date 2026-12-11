var Media=Function.extend(Object, function () {
	var _=this(Media);
	Media=_[Media];

	function Media(value) {
		_['base'].apply(this, arguments);
		this.Id=value.id??`media_${Date.now()}_${Math.random().toString(36).slice(2)}`;
		this.MimeType=value.mimeType??this.MimeType;
		this.Title=value.title??null;
		this.MediaId=value.mediaId??null;
		if (null!=value.data) {
			this.Data=value.data;
		}
		else if (0<(value.base64?.length??0)) {
			let binary=atob(value.base64);
			let bytes=new Uint8Array(binary.length);
			for (let i=0; i<binary.length; i++) {
				bytes[i]=binary.charCodeAt(i);
			}
			this.Data=new Blob([bytes], {type: this.MimeType});
		}
		else {
			this.Data=null;
		}
	}

	Media.From=function (value) {
		if (null==value||value instanceof Media) {
			return value;
		}
		if (true===/^video\//.test(value.mimeType)) {
			return new Media.Video(value);
		}
		if (true===/^image\//.test(value.mimeType)) {
			return new Media.Image(value);
		}
		return new Media(value);
	};

	Media.GetContentAsync=async function (media) {
		if (0<(media?.base64?.length??0)) {
			if (0<(media?.mimeType?.length??0)) {
				return media;
			}
		}
		if (0===(media?.mediaId?.length??0)) {
			ThrowHelper.Throw('Media has neither content nor a mediaId.');
		}
		let content=await Flow.media.getBase64({mediaId:media.mediaId});
		if (0===(content?.base64?.length??0)) {
			ThrowHelper.Throw('Flow did not return media content.');
		}
		let mimeType=content.mimeType??media.mimeType;
		if (0===(mimeType?.length??0)) {
			ThrowHelper.Throw('Flow did not return a media MIME type.');
		}
		return {...media, ...content, mimeType};
	};

	Media.CreateAsync=async function (value) {
		let content=await Media.GetContentAsync(value);
		if (false===/^image\//.test(content.mimeType)) {
			return Media.From(content);
		}
		let dimensions=await Media.Image.GetDimensionsAsync(content);
		return new Media.Image({...content, width:dimensions.Width, height:dimensions.Height});
	};

	_['public'].ToBase64=async function () {
		let bytes=new Uint8Array(await this.Data.arrayBuffer());
		let parts=[];
		for (let i=0; i<bytes.length; i+=32768) {
			parts.push(String.fromCharCode(...bytes.subarray(i, i+32768)));
		}
		return btoa(parts.join(''));
	};

	_['public'].toJSON=function () {
		return {id: this.Id, mimeType: this.MimeType, title: this.Title, mediaId: this.MediaId};
	};

	_['public'].Id=null;
	_['public'].MimeType='application/octet-stream';
	_['public'].Data=null;
	_['public'].Title=null;
	_['public'].MediaId=null;

	var Image=Function.extend(Media, function () {
		var _=this(Image);
		Image=_[Image];

		function Image(value) {
			_['base'].apply(this, arguments);
			this.Width=value.width??null;
			this.Height=value.height??null;
		}

		Image.GetDimensionsAsync=async function (value) {
			let width=value?.width??value?.Width;
			let height=value?.height??value?.Height;
			if ((0<width)&&(0<height)) {
				return new Dimensions(width, height);
			}
			let source=new globalThis.Image();
			let url=null!=value?.Data?URL.createObjectURL(value.Data):null;
			try {
				source.src=url??`data:${value.mimeType};base64,${value.base64}`;
				await source.decode();
				if ((0===source.naturalWidth)||(0===source.naturalHeight)) {
					ThrowHelper.Throw('Unable to read image dimensions.');
				}
				return new Dimensions(source.naturalWidth, source.naturalHeight);
			}
			finally {
				if (null!=url) {
					URL.revokeObjectURL(url);
				}
			}
		};

		Image.GetAspectRatio=function (dimensions) {
			let a=dimensions.Width;
			let b=dimensions.Height;
			for (; 0!==b; ) {
				[a, b]=[b, a%b];
			}
			return `${dimensions.Width/a}:${dimensions.Height/a}`;
		};

		Image.CreateAsync=async function (request, selected, version) {
			let image=true===request.UseCurrentImage?selected:null;
			let mediaId=image?.MediaId;
			let ratio=request.AspectRatio;
			if ((null==ratio)||('original'===ratio)) {
				ratio=null!=image?Image.GetAspectRatio(await Image.GetDimensionsAsync(image)):undefined;
			}
			if ((null!=image)&&(0===(mediaId?.length??0))) {
				let upload=await Flow.upload({base64:await image.ToBase64(), mimeType:image.MimeType, name:image.Title});
				mediaId=upload.mediaId;
			}
			let result=await Flow.generate.image({prompt:request.Prompt
				, referenceImageMediaIds:null!=mediaId?[mediaId]:undefined
				, aspectRatio:ratio, modelDisplayName:'🍌 Nano Banana 2.1'});
			result=await Media.GetContentAsync(result);
			let dimensions=await Image.GetDimensionsAsync(result);
			return new Image({id:`ver_${Date.now()}`, base64:result.base64
				, mimeType:result.mimeType, mediaId:result.mediaId
				, width:dimensions.Width, height:dimensions.Height
				, title:null!=version?`Modified version #${version}`:'Generated image'});
		};

		_['public'].Width=null;
		_['public'].Height=null;

		_['public'].toJSON=function () {
			return {id: this.Id, mimeType: this.MimeType, title: this.Title, mediaId: this.MediaId, width: this.Width, height: this.Height};
		};
	});

	var Video=Function.extend(Media, function () {
		var _=this(Video);
		Video=_[Video];
		function Video(value) {
			_['base'].apply(this, arguments);
			this.DurationSeconds=value.durationSeconds??null;
			this.Resolution=value.resolution??null;
		}

		_['public'].DurationSeconds=null;
		_['public'].Resolution=null;

		_['public'].toJSON=function () {
			return {id: this.Id, mimeType: this.MimeType, title: this.Title, mediaId: this.MediaId, durationSeconds: this.DurationSeconds, resolution: this.Resolution};
		};
	});

	Media.Image=Image;
	Media.Video=Video;
});
